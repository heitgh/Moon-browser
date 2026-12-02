import { button, element, icon } from '../browser-shell/dom.js';
import type { SettingsSection } from '../customization/settings-catalog.js';
import { DEFAULT_LAB_PRESET, isLabLayoutChange, isLabPreset, LAB_PRESETS, type LabLayoutChange, type LabPreset, type LabPresetLayout } from './lab-presets.js';

interface PresetUndo { readonly preset: LabPreset; readonly layout: LabLayoutChange | null }
interface LabOptions {
  root: HTMLElement; rail: HTMLElement; toolbar: HTMLElement; home: HTMLElement;
  navigate(url: string): void; settings(section?: SettingsSection): void;
  contentVisible(visible: boolean): Promise<void>;
  tabs(): readonly {id: string; title: string; url: string; workspaceId?: string}[];
  activate(id: string): void;
  railControls: ReadonlyMap<string, HTMLElement>;
  workspaces?: ()=>readonly {id:string;name:string}[];
  presetLayout: LabPresetLayout;
  capture?(): Promise<boolean>;
  offline?: boolean;
}
const KEY = 'moon:lab:chrome:v3';
const LEGACY_KEY = 'moon:lab:chrome:v2';
function safeSite(value: string): string {
  if(!value.trim())return '';
  const url=new URL(value.trim());
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Error('Invalid site');
  return url.href;
}
const services = [
  ['chatgpt', 'ChatGPT', 'https://chatgpt.com', 'sparkles'],
  ['music', 'Música e podcasts', 'https://open.spotify.com', 'play'],
  ['youtube', 'YouTube', 'https://youtube.com', 'play'],
  ['whatsapp', 'WhatsApp', 'https://web.whatsapp.com', 'note']
] as const;
export function installLabChrome(o: LabOptions): void {
  const storage = localStorage;
  const offline = o.offline ?? true;
  const offlineMessage = 'Este laboratório está offline. Nenhum endereço foi aberto.';
  let mode: LabPreset = DEFAULT_LAB_PRESET;
  let undo: PresetUndo | undefined;
  let enabled: string[] = ['chatgpt','music'];
  let custom = '';
  let showPreviews = true;
  let hiddenTools = ['commands','profiles','translate','research','focus','history','downloads'];
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? storage.getItem(LEGACY_KEY) ?? '{}');
    if (isLabPreset(saved.mode)) mode = saved.mode;
    if (typeof saved.showPreviews === 'boolean') showPreviews = saved.showPreviews;
    if (isLabPreset(saved.undo?.preset) && (saved.undo.layout === null || isLabLayoutChange(saved.undo.layout))) undo = saved.undo;
    if (Array.isArray(saved.enabled)) enabled = saved.enabled.filter((id: unknown): id is string => typeof id === 'string' && services.some(s=>s[0]===id));
    if (typeof saved.custom === 'string') { try { custom = safeSite(saved.custom); } catch { custom = ''; } }
    if (Array.isArray(saved.hiddenTools)) hiddenTools = saved.hiddenTools.filter((id: unknown): id is string=>typeof id==='string' && o.railControls.has(id) && id!=='settings');
  } catch { /* Invalid optional preferences use the laboratory defaults. */ }
  const save = (): boolean => {
    try { storage.setItem(KEY, JSON.stringify({mode,undo,enabled,custom,hiddenTools,showPreviews})); return true; }
    catch { announce('Não foi possível salvar suas preferências neste perfil.'); return false; }
  };
  const applyTools = () => { for(const [id,control] of o.railControls) control.dataset.labHidden = String(hiddenTools.includes(id)); };
  applyTools();
  o.root.dataset.labMode = mode;
  const panel = element('section','moon-lab-panel'); panel.hidden = true;
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  const header = element('header','moon-lab-panel-header');
  const title = element('h2',''); title.id='moon-lab-panel-title'; panel.setAttribute('aria-labelledby',title.id);
  const close = button('moon-icon-button','Fechar painel rápido'); close.append(icon('close'));
  const body = element('div','moon-lab-panel-body');
  const panelStatus = element('p', 'moon-lab-notice moon-lab-panel-status');
  panelStatus.setAttribute('role', 'status');
  const chromeStatus = element('p', 'moon-lab-notice moon-lab-chrome-status');
  chromeStatus.setAttribute('role', 'status');
  const announce = (message: string) => {
    (panel.isConnected ? panelStatus : chromeStatus).textContent = message;
  };
  let opener: HTMLElement | undefined;
  let generation = 0;
  let visibility = Promise.resolve();
  const background = new Map<HTMLElement, boolean>();
  const setVisible = (visible: boolean) => {
    visibility = visibility.catch(() => {}).then(() => o.contentVisible(visible));
    return visibility;
  };
  async function hide(): Promise<void> {
    const current = ++generation;
    panel.hidden = true;
    panel.remove();
    for (const [node, wasInert] of background) node.toggleAttribute('inert', wasInert);
    background.clear();
    try { await setVisible(true); }
    catch { announce('Não foi possível restaurar a visualização da página.'); }
    if (current === generation) opener?.focus();
  }
  close.addEventListener('click', () => { void hide(); });
  header.append(title, close);
  panel.append(header, panelStatus, body);
  panel.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      void hide();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')]
      .filter(control => !control.closest('[hidden]'));
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });
  async function show(label: string, build: () => void, from?: HTMLElement): Promise<void> {
    const current = ++generation;
    if (!panel.isConnected) opener = from ?? (document.activeElement instanceof HTMLElement ? document.activeElement : undefined);
    try { await setVisible(false); }
    catch {
      if (current === generation) announce('Não foi possível abrir o painel agora.');
      return;
    }
    if (current !== generation) return;
    chromeStatus.textContent = '';
    panelStatus.textContent = '';
    title.textContent = label;
    body.replaceChildren();
    build();
    body.scrollTop = 0;
    for (const child of o.root.children) {
      if (!(child instanceof HTMLElement) || child === panel || background.has(child)) continue;
      background.set(child, child.hasAttribute('inert'));
      child.setAttribute('inert', '');
    }
    o.root.append(panel);
    panel.hidden = false;
    close.focus();
  }
  const openOrExplain = (label: string, url: string, from: HTMLElement) => {
    if (!offline) {
      if (panel.isConnected) void hide().then(() => o.navigate(url));
      else o.navigate(url);
      return;
    }
    if (panel.isConnected) announce(offlineMessage);
    else void show(label, () => body.append(element('p', 'moon-lab-notice', offlineMessage)), from);
  };
  const action = (parent: HTMLElement, label: string, name: Parameters<typeof icon>[0], run: (b: HTMLButtonElement)=>void) => {
    const b=button('moon-rail-button moon-lab-rail-action',label); b.append(icon(name)); b.addEventListener('click',()=>run(b)); parent.append(b); return b;
  };
  const panelAction = (parent: HTMLElement, label: string, name: Parameters<typeof icon>[0], run: (b: HTMLButtonElement) => void) => {
    const control = button('moon-lab-service', label, name);
    control.append(element('span', '', label));
    control.addEventListener('click', () => run(control));
    parent.append(control);
  };
  const links = element('div','moon-lab-rail-services');
  function renderLinks(): void { links.replaceChildren(); services.filter(s=>enabled.includes(s[0])).forEach(s=>action(links,s[1],s[3],b=>{
    if(s[0]==='music') { void show('Música e podcasts',()=>{
      body.append(element('p','moon-lab-notice',offline ? 'Seus serviços em um só lugar. Esta edição offline mostra os atalhos; a reprodução depende de navegação online.' : 'Escolha o serviço para abrir no Moon.'));
      const grid=element('div','moon-lab-service-grid');
      for(const [name,url] of [['Spotify','https://open.spotify.com'],['YouTube Music','https://music.youtube.com'],['Deezer','https://www.deezer.com'],['Apple Music','https://music.apple.com']]){const link=button('moon-lab-service',`Abrir ${name}`);link.textContent=name!;link.addEventListener('click', () => openOrExplain(name!, url!, link));grid.append(link);}body.append(grid);
    },b); } else openOrExplain(s[1], s[2], b);
  }));
    if(custom) action(links,'Meu site','grid',b=>openOrExplain('Meu site', custom, b)); }
  o.rail.insertBefore(links,o.rail.querySelector('.moon-rail-spacer')); renderLinks();
  const openStudio = (section?: SettingsSection) => {
    if (o.home.classList.contains('is-home-editing')) {
      announce('Aplique ou cancele a edição da Home antes de abrir o Moon Studio.');
      return;
    }
    void hide().then(() => o.settings(section));
  };
  const openQuick = (from?: HTMLElement) => { void show('Sua barra, do seu jeito',()=>{
    panelAction(body, 'Cores e papel de parede', 'palette', () => openStudio('appearance'));
    body.append(element('p','moon-lab-notice','Escolha uma prévia e confirme para aplicar o preset.'));
    const presets = element('section', 'moon-lab-presets');
    const label = element('label', 'moon-lab-quick-row', 'Estilo da interface');
    const select = document.createElement('select');
    select.className = 'moon-lab-mode-switch';
    select.setAttribute('aria-label', 'Estilo da interface');
    for (const [value, preset] of Object.entries(LAB_PRESETS)) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = preset.label;
      select.append(option);
    }
    const cards = element('div', 'moon-lab-preset-grid');
    const previews = new Map<LabPreset, HTMLButtonElement>();
    for (const [key, preset] of Object.entries(LAB_PRESETS)) {
      if (!isLabPreset(key)) continue;
      const preview = button('moon-lab-preset-card', `Prévia de ${preset.label}`);
      preview.dataset.preset = key;
      const thumbnail = element('span', 'moon-lab-preset-thumbnail');
      thumbnail.setAttribute('aria-hidden', 'true');
      thumbnail.append(element('span', 'moon-lab-thumbnail-toolbar'), element('span', 'moon-lab-thumbnail-tabs'), element('span', 'moon-lab-thumbnail-home'));
      preview.append(thumbnail, element('span', 'moon-lab-preset-name', preset.label), element('span', 'moon-lab-preset-current'));
      preview.addEventListener('click', () => { select.value = key; sync(); });
      previews.set(key, preview);
      cards.append(preview);
    }
    const description = element('p', 'moon-lab-preset-description');
    description.id = 'moon-lab-preset-description';
    description.setAttribute('aria-live', 'polite');
    select.setAttribute('aria-describedby', description.id);
    const result = element('p', 'moon-lab-notice');
    result.setAttribute('role', 'status');
    const apply = button('moon-primary-button', 'Aplicar preset');
    apply.textContent = 'Aplicar preset';
    const revert = button('moon-secondary-button', 'Desfazer preset');
    revert.textContent = 'Desfazer preset';
    const restoreLabel = offline ? 'Restaurar padrão do laboratório' : 'Restaurar padrão do Moon';
    const restore = button('moon-secondary-button', restoreLabel);
    restore.textContent = restoreLabel;
    const restoreDescription = element('p', 'moon-lab-notice', 'O padrão usa o estilo Minimalista, com abas no topo e barras compactas.');
    restoreDescription.id = 'moon-lab-restore-description';
    restore.setAttribute('aria-describedby', restoreDescription.id);
    const actions = element('div', 'moon-lab-preset-actions');
    actions.append(apply, revert, restore);
    let busy = false;
    const sync = () => {
      const choice = isLabPreset(select.value) ? select.value : mode;
      description.textContent = LAB_PRESETS[choice].description;
      for (const [key, preview] of previews) {
        preview.setAttribute('aria-pressed', String(key === choice));
        preview.setAttribute('aria-current', String(key === mode));
        preview.disabled = busy;
        preview.querySelector('.moon-lab-preset-current')!.textContent = key === mode ? 'Em uso' : '';
      }
      select.disabled = busy;
      apply.disabled = busy;
      revert.disabled = busy || !undo;
      restore.disabled = busy;
    };
    const run = async (change: () => Promise<string>) => {
      busy = true;
      result.textContent = '';
      sync();
      try { result.textContent = await change(); }
      catch (error) { result.textContent = error instanceof Error ? error.message : 'Não foi possível aplicar a mudança.'; }
      finally { busy = false; sync(); }
    };
    const setMode = (next: LabPreset) => {
      mode = next;
      o.root.dataset.labMode = mode;
      select.value = mode;
      return save();
    };
    const applyChoice = (next: LabPreset, restored = false) => {
      if (busy) return;
      void run(async () => {
        const layout = await o.presetLayout.apply(next);
        if (next === mode && !layout) {
          select.value = mode;
          return restored ? (offline ? 'O padrão do laboratório já está ativo.' : 'O padrão do Moon já está ativo.') : 'O preset já está aplicado.';
        }
        undo = { preset: mode, layout };
        if (!setMode(next)) return 'A aparência mudou nesta janela. O preset não pôde ser salvo.';
        return restored ? (offline ? 'Padrão do laboratório restaurado.' : 'Padrão do Moon restaurado.') : `${LAB_PRESETS[next].label} aplicado.`;
      });
    };
    apply.addEventListener('click', () => {
      if (isLabPreset(select.value)) applyChoice(select.value);
    });
    restore.addEventListener('click', () => applyChoice(DEFAULT_LAB_PRESET, true));
    revert.addEventListener('click', () => {
      const change = undo;
      if (busy || !change) return;
      void run(async () => {
        if (change.layout) await o.presetLayout.undo(change.layout);
        undo = undefined;
        return setMode(change.preset) ? `${LAB_PRESETS[mode].label} restaurado.` : 'A aparência anterior voltou nesta janela. O preset não pôde ser salvo.';
      });
    });
    select.value = mode;
    select.addEventListener('change', sync);
    sync();
    label.append(select);
    presets.append(label, cards, description, actions, restoreDescription, result);
    body.append(presets);
    body.append(element('h3','','Ferramentas do Moon'));
    for(const [id,control] of o.railControls){if(id==='settings'||control.hidden)continue;const row=element('label','moon-lab-quick-row',control.getAttribute('aria-label')||id);const check=document.createElement('input');check.type='checkbox';check.checked=!hiddenTools.includes(id);check.addEventListener('change',()=>{hiddenTools=check.checked?hiddenTools.filter(x=>x!==id):[...hiddenTools,id];applyTools();save();});row.append(check);body.append(row);}
    const previewPreference = element('label', 'moon-lab-quick-row', 'Mostrar catálogo de recursos em preparação');
    const previewToggle = element('input');
    previewToggle.type = 'checkbox';
    previewToggle.checked = showPreviews;
    previewToggle.addEventListener('change', () => {
      showPreviews = previewToggle.checked;
      save();
    });
    previewPreference.append(previewToggle);
    body.append(previewPreference, element('h3','','Serviços na lateral'));
    for(const [id,name] of services) { const row=element('label','moon-lab-quick-row',name); const input=document.createElement('input');input.type='checkbox';input.checked=enabled.includes(id);input.addEventListener('change',()=>{enabled=input.checked?[...enabled,id]:enabled.filter(x=>x!==id);save();renderLinks();});row.append(input);body.append(row); }
    const form=document.createElement('form'); const site=document.createElement('input');site.type='url';site.placeholder='https://seu-site.com';site.value=custom;site.setAttribute('aria-label','Endereço do meu site');
    const submit=button('moon-secondary-button','Salvar site');submit.textContent='Salvar site';submit.type='submit';
    const status=element('p','moon-lab-notice');status.setAttribute('role','status');
    form.addEventListener('submit',e=>{e.preventDefault();try{const url=site.value.trim()?new URL(site.value.trim()):undefined;if(url&&(!['https:','http:'].includes(url.protocol)||url.username||url.password))throw Error();custom=url?.href||'';save();renderLinks();status.textContent=custom?(offline?'Atalho salvo. A navegação está bloqueada nesta edição offline.':'Atalho salvo.'): 'Atalho removido.';}catch{status.textContent='Use um endereço HTTP ou HTTPS sem credenciais.';}});
    form.append(site,submit,status);body.append(element('h3','','Seu site favorito'),form);
    const studio = button('moon-primary-button', 'Abrir Moon Studio');
    studio.textContent = 'Abrir Moon Studio';
    studio.addEventListener('click', () => openStudio());
    body.append(studio);
  },from); };
  const railEntry = action(o.rail,'Configurar barra lateral','settings',b=>openQuick(b));
  railEntry.classList.add('moon-lab-sidebar-entry');
  railEntry.append(element('span', 'moon-rail-label', 'Personalizar barra'));
  o.rail.insertBefore(railEntry, o.rail.querySelector('.moon-brand')?.nextSibling ?? o.rail.firstChild);
  const homeEntry = button('moon-secondary-button moon-lab-home-entry', 'Personalizar meu Moon', 'settings');
  homeEntry.append(element('span', '', 'Personalizar meu Moon'));
  homeEntry.addEventListener('click', () => openQuick(homeEntry));
  o.home.append(homeEntry);

  const tools = element('div','moon-lab-toolbar-actions');
  const openTabMap = (from: HTMLElement) => { void show('Seu mapa de abas',()=>{
    body.append(element('p','moon-lab-notice','As áreas de trabalho reúnem contexto. Selecione uma aba para retomar.'));
    const groups=new Map<string, ReturnType<LabOptions['tabs']>[number][]>();
    for(const tab of o.tabs()){const key=tab.workspaceId||'Atual';groups.set(key,[...(groups.get(key)||[]),tab]);}
    for(const [workspace,tabs] of groups){const group=element('section','moon-lab-tab-group');group.append(element('h3','',`${o.workspaces?.().find(w=>w.id===workspace)?.name || 'Área atual'} · ${tabs.length}`));for(const tab of tabs){const item=button('moon-lab-service',`Retomar ${tab.title}`);item.textContent=tab.title||'Nova guia';item.addEventListener('click',()=>{void hide().then(()=>o.activate(tab.id));});group.append(item);}body.append(group);}
  },from); };
  action(tools, 'Organizar abas', 'grid', openTabMap).classList.add('moon-lab-toolbar-direct');
  const showCatalogue = (from: HTMLElement) => {
    void show('Recursos em preparação', () => {
      body.append(element('p', 'moon-lab-notice', offline ? 'Estes recursos estão indisponíveis no laboratório.' : 'Estes recursos ainda estão em preparação nesta interface.'));
      const catalogue = element('dl', 'moon-lab-catalogue');
      const entries = [
        ['Moon AI', 'Pesquisa com IA, resumo de páginas e conversa.'],
        ['Conexões MCP', 'Conexão com servidores MCP.'],
        ['Extensões', 'Instalação e gerenciamento de extensões.'],
        ['Conta Moon', 'Login e sincronização. Este perfil é local.']
      ];
      if (!o.capture) entries.push(['Captura de página', 'Salvamento da área visível da página como imagem.']);
      for (const [name, description] of entries) {
        const item = element('div', 'moon-lab-catalogue-item');
        item.append(element('dt', '', name), element('dd', '', description));
        catalogue.append(item);
      }
      body.append(catalogue);
    }, from);
  };
  const capturePage = o.capture;
  const runCapture = capturePage && ((trigger: HTMLButtonElement) => {
      trigger.disabled = true;
      announce('Preparando a captura da página.');
      void (async () => {
        let message: string;
        try { message = await capturePage() ? 'Captura salva.' : 'Captura cancelada.'; }
        catch { message = 'Não foi possível capturar a página.'; }
        finally { trigger.disabled = false; }
        chromeStatus.textContent = '';
        if (panel.isConnected) announce(message);
        else await show('Capturar página', () => { panelStatus.textContent = message; }, trigger);
      })();
  });
  if (runCapture) action(tools, 'Capturar página', 'download', runCapture).classList.add('moon-lab-toolbar-direct');
  const toolsLabel = offline ? 'Ferramentas do laboratório' : 'Ferramentas do Moon';
  const hub = action(tools, toolsLabel, 'moon', trigger => {
    void show(toolsLabel, () => {
      const shortcuts = element('div', 'moon-lab-hub-actions');
      panelAction(shortcuts, 'Estilo e barra lateral', 'settings', openQuick);
      panelAction(shortcuts, 'Organizar abas', 'grid', openTabMap);
      if (runCapture) panelAction(shortcuts, 'Capturar página', 'download', () => { void hide().then(() => runCapture(trigger)); });
      if (showPreviews) panelAction(shortcuts, 'Recursos em preparação', 'note', showCatalogue);
      for (const [id, control] of o.railControls) {
        if (id === 'settings' || control.hidden) continue;
        const label = control.getAttribute('aria-label') || id;
        panelAction(shortcuts, label, 'grid', () => { void hide().then(() => control.click()); });
      }
      body.append(shortcuts);
    }, trigger);
  });
  hub.classList.add('moon-lab-toolbar-hub');
  hub.append(element('span', 'moon-lab-toolbar-hub-label', 'Ferramentas'));
  if (offline) {
    const badge = element('span', 'moon-lab-offline-badge', 'Laboratório offline');
    o.toolbar.append(badge);
  }
  o.toolbar.append(tools, chromeStatus);
  const composer=element('section','moon-lab-composer');
  composer.append(element('div','moon-lab-composer-header','Um lugar para suas próximas ideias'));
  const input = element('textarea', 'moon-lab-composer-body');
  input.rows = 2;
  input.placeholder = offline ? 'Escreva uma consulta' : 'Pesquisar ou digitar um endereço';
  input.setAttribute('aria-label', 'Pesquisar com o Moon');
  const composerStatus = element('p', 'moon-lab-notice moon-lab-composer-status', offline ? 'A pesquisa na web fica indisponível no laboratório offline.' : '');
  composerStatus.setAttribute('role', 'status');
  const actions = element('div', 'moon-lab-composer-actions');
  const search = button('moon-primary-button', 'Pesquisar na web');
  search.textContent = 'Pesquisar';
  search.addEventListener('click', () => {
    if (offline) composerStatus.textContent = 'Pesquisa indisponível offline. Sua consulta continua neste campo.';
    else if (input.value.trim()) o.navigate(input.value.trim());
  });
  actions.append(composerStatus, search);
  composer.append(input, actions);
  o.home.append(composer);
  const settingsObserver = new MutationObserver(()=>{const studio=o.root.querySelector('.moon-settings-sidebar');if(studio&&!studio.querySelector('.moon-lab-settings-entry')){const entry=button('moon-secondary-button moon-lab-settings-entry','Estilo e barra lateral');entry.textContent='Estilo e barra lateral';entry.addEventListener('click',()=>openQuick(entry));studio.append(entry);}});
  settingsObserver.observe(o.root,{childList:true,subtree:true});
}
