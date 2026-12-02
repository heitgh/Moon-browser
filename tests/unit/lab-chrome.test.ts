// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { installLabChrome } from '../../ui/lab/lab-chrome.js';

afterEach(()=>{document.body.replaceChildren();localStorage.clear();});
function mount(capture?: () => Promise<boolean>){
  const root=document.createElement('div');const rail=document.createElement('aside');const toolbar=document.createElement('div');const home=document.createElement('main');root.append(rail,toolbar,home);document.body.append(root);
  const navigate=vi.fn();const contentVisible=vi.fn(async()=>{});
  const presetApply = vi.fn(async () => null);
  const settings = vi.fn();
  installLabChrome({root,rail,toolbar,home,navigate,contentVisible,settings,tabs:()=>[{id:'one',title:'Minha aba',url:'moon://newtab'}],activate:vi.fn(),railControls:new Map(),presetLayout:{apply:presetApply,undo:vi.fn(async()=>{})}, ...(capture ? {capture} : {})});
  return {root,navigate,contentVisible,presetApply,settings};
}
const control = (root: HTMLElement, label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
async function quick(root:HTMLElement){control(root,'Configurar barra lateral').click();await vi.waitFor(()=>expect(root.querySelector('[role="dialog"]')).not.toBeNull());}
async function tools(root: HTMLElement) {
  control(root, 'Ferramentas do laboratório').click();
  await vi.waitFor(() => expect(root.querySelector('[role="dialog"] h2')?.textContent).toBe('Ferramentas do laboratório'));
}
it('defaults to Minimal and persists an explicit, reversible preset choice',async()=>{
  const {root}=mount();
  expect(root.dataset.labMode).toBe('minimal');
  await quick(root);
  const select=root.querySelector('select')!;
  const apply=root.querySelector<HTMLButtonElement>('[aria-label="Aplicar preset"]')!;
  const undo=root.querySelector<HTMLButtonElement>('[aria-label="Desfazer preset"]')!;
  expect([...select.options].map(option=>option.value)).toEqual(['minimal','classic','focus','gamer','custom']);
  select.value='classic';select.dispatchEvent(new Event('change'));
  expect(root.dataset.labMode).toBe('minimal');
  apply.click();
  await vi.waitFor(()=>expect(root.dataset.labMode).toBe('classic'));
  expect(JSON.parse(localStorage.getItem('moon:lab:chrome:v3')!).mode).toBe('classic');
  const reloaded=mount().root;
  expect(reloaded.dataset.labMode).toBe('classic');
  undo.click();
  await vi.waitFor(()=>expect(root.dataset.labMode).toBe('minimal'));
});
it('reads v2 preferences without resetting the active profile',async()=>{
  const legacy={mode:'classic',enabled:['music'],custom:'https://example.test/',hiddenTools:[]};
  localStorage.setItem('moon:lab:chrome:v2',JSON.stringify(legacy));
  const {root}=mount();
  expect(root.dataset.labMode).toBe('classic');
  expect(root.querySelector('[aria-label="ChatGPT"]')).toBeNull();
  expect(root.querySelector('[aria-label="Meu site"]')).not.toBeNull();
  await quick(root);
  const select=root.querySelector('select')!;
  select.value='custom';select.dispatchEvent(new Event('change'));
  root.querySelector<HTMLButtonElement>('[aria-label="Aplicar preset"]')!.click();
  await vi.waitFor(()=>expect(root.dataset.labMode).toBe('custom'));
  expect(JSON.parse(localStorage.getItem('moon:lab:chrome:v3')!)).toMatchObject({...legacy,mode:'custom'});
  expect(JSON.parse(localStorage.getItem('moon:lab:chrome:v2')!)).toEqual(legacy);
});
it('rejects script URLs and credentials without navigating',async()=>{
  const {root,navigate}=mount();await quick(root);const input=root.querySelector('input[type=url]') as HTMLInputElement;const form=input.closest('form')!;
  for(const value of ['javascript:alert(1)','https://user:password@example.com']){input.value=value;form.dispatchEvent(new Event('submit',{cancelable:true}));expect(root.textContent).toContain('sem credenciais');}
  expect(navigate).not.toHaveBeenCalled();expect(localStorage.getItem('moon:lab:chrome:v3')).toBeNull();
});
it('describes future resources in one read-only catalogue', async () => {
  const { root, navigate, contentVisible } = mount();
  await tools(root);
  control(root, 'Recursos em preparação').click();
  const dialog = root.querySelector('[role="dialog"]')!;
  await vi.waitFor(() => expect(dialog.querySelector('h2')?.textContent).toBe('Recursos em preparação'));
  expect(dialog.textContent).toContain('indisponíveis no laboratório');
  expect([...dialog.querySelectorAll('dt')].map(node => node.textContent)).toEqual(['Moon AI', 'Conexões MCP', 'Extensões', 'Conta Moon', 'Captura de página']);
  expect(dialog.querySelectorAll('button')).toHaveLength(1);
  expect(contentVisible).toHaveBeenCalledWith(false);
  expect(navigate).not.toHaveBeenCalled();
});

it('restores the laboratory default separately from undoing a preset', async () => {
  localStorage.setItem('moon:lab:chrome:v3', JSON.stringify({mode:'gamer', enabled:['music'], custom:'https://example.test/'}));
  const { root, presetApply } = mount();
  await quick(root);
  const undo = control(root, 'Desfazer preset');
  expect(undo.disabled).toBe(true);
  control(root, 'Restaurar padrão do laboratório').click();
  await vi.waitFor(() => expect(root.dataset.labMode).toBe('minimal'));
  expect(presetApply).toHaveBeenCalledWith('minimal');
  expect(JSON.parse(localStorage.getItem('moon:lab:chrome:v3')!)).toMatchObject({mode:'minimal', enabled:['music'], custom:'https://example.test/'});
  undo.click();
  await vi.waitFor(() => expect(root.dataset.labMode).toBe('gamer'));
});

it('opens the appearance section directly from the Home customization panel', async () => {
  const {root, settings, contentVisible}=mount();
  control(root, 'Personalizar meu Moon').click();
  await vi.waitFor(() => expect(control(root, 'Cores e papel de parede')).toBeTruthy());
  control(root, 'Cores e papel de parede').click();
  await vi.waitFor(() => expect(settings).toHaveBeenCalledWith('appearance'));
  expect(root.querySelector('[role="dialog"]')).toBeNull();
  expect(contentVisible.mock.calls).toEqual([[false], [true]]);
});

it('keeps Home editing open when the quick panel offers Moon Studio', async () => {
  const { root, settings } = mount();
  root.querySelector('main')!.classList.add('is-home-editing');
  control(root, 'Personalizar meu Moon').click();
  await vi.waitFor(() => expect(control(root, 'Cores e papel de parede')).toBeTruthy());
  control(root, 'Cores e papel de parede').click();
  expect(root.querySelector('.moon-lab-panel-status')?.textContent).toContain('Aplique ou cancele a edição da Home');
  expect(settings).not.toHaveBeenCalled();
});

it('exposes customization from Home and stages a thumbnail without applying it', async () => {
  const { root, presetApply } = mount();
  expect(root.querySelector('.moon-lab-offline-badge')?.textContent).toBe('Laboratório offline');
  root.querySelector<HTMLButtonElement>('[aria-label="Personalizar meu Moon"]')!.click();
  await vi.waitFor(() => expect(root.querySelectorAll('.moon-lab-preset-card')).toHaveLength(5));
  const focus = root.querySelector<HTMLButtonElement>('[aria-label="Prévia de Foco"]')!;
  focus.click();
  expect(focus.getAttribute('aria-pressed')).toBe('true');
  expect(root.querySelector('.moon-lab-preset-description')?.textContent).toContain('Abas verticais');
  expect(root.dataset.labMode).toBe('minimal');
  expect(presetApply).not.toHaveBeenCalled();
  expect(localStorage.getItem('moon:lab:chrome:v3')).toBeNull();
  root.querySelector<HTMLButtonElement>('[aria-label="Aplicar preset"]')!.click();
  await vi.waitFor(() => expect(root.dataset.labMode).toBe('focus'));
  expect(presetApply).toHaveBeenCalledWith('focus');
});

it('makes the panel modal, cycles focus and restores the triggering control on Escape', async () => {
  const { root, contentVisible } = mount();
  const trigger = root.querySelector<HTMLButtonElement>('[aria-label="Personalizar meu Moon"]')!;
  const rail = root.querySelector('aside')!;
  rail.setAttribute('inert', '');
  trigger.click();
  await vi.waitFor(() => expect(root.querySelector('[aria-modal="true"]')).not.toBeNull());
  const panel = root.querySelector<HTMLElement>('[role="dialog"]')!;
  const close = panel.querySelector<HTMLButtonElement>('[aria-label="Fechar painel rápido"]')!;
  const studio = panel.querySelector<HTMLButtonElement>('[aria-label="Abrir Moon Studio"]')!;
  expect(document.activeElement).toBe(close);
  expect(trigger.closest('main')?.hasAttribute('inert')).toBe(true);
  close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  expect(document.activeElement).toBe(studio);
  studio.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  expect(document.activeElement).toBe(close);
  close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(root.querySelector('[role="dialog"]')).toBeNull();
  expect(trigger.closest('main')?.hasAttribute('inert')).toBe(false);
  expect(rail.hasAttribute('inert')).toBe(true);
  expect(contentVisible.mock.calls).toEqual([[false], [true]]);
});

it('shows an offline explanation without navigating or clearing the query', async () => {
  const { root, navigate } = mount();
  const query = root.querySelector<HTMLTextAreaElement>('.moon-lab-composer-body')!;
  query.value = 'Uma pesquisa de teste';
  root.querySelector<HTMLButtonElement>('[aria-label="Pesquisar na web"]')!.click();
  expect(query.value).toBe('Uma pesquisa de teste');
  expect(root.querySelector('.moon-lab-composer-status')?.textContent).toContain('Pesquisa indisponível offline');

  root.querySelector<HTMLButtonElement>('[aria-label="ChatGPT"]')!.click();
  await vi.waitFor(() => expect(root.querySelector('[role="dialog"]')?.textContent).toContain('Nenhum endereço foi aberto.'));
  root.querySelector<HTMLButtonElement>('[aria-label="Fechar painel rápido"]')!.click();
  await vi.waitFor(() => expect(root.querySelector('[role="dialog"]')).toBeNull());
  root.querySelector<HTMLButtonElement>('[aria-label="Música e podcasts"]')!.click();
  await vi.waitFor(() => expect(root.querySelector('[aria-label="Abrir Spotify"]')).not.toBeNull());
  root.querySelector<HTMLButtonElement>('[aria-label="Abrir Spotify"]')!.click();
  expect(root.querySelector('.moon-lab-panel-status')?.textContent).toContain('Nenhum endereço foi aberto.');
  expect(navigate).not.toHaveBeenCalled();
});

it('persists optional catalogue visibility without changing configured services', async () => {
  const { root } = mount();
  await quick(root);
  const label = [...root.querySelectorAll('label')].find(node => node.textContent?.includes('Mostrar catálogo de recursos em preparação'));
  const toggle = label!.querySelector<HTMLInputElement>('input')!;
  toggle.checked = false;
  toggle.dispatchEvent(new Event('change'));
  control(root, 'Fechar painel rápido').click();
  await tools(root);
  expect(control(root, 'Recursos em preparação')).toBeNull();
  expect(root.querySelector<HTMLElement>('[aria-label="Música e podcasts"]')?.hidden).toBe(false);
  const reloaded = mount().root;
  await tools(reloaded);
  expect(control(reloaded, 'Recursos em preparação')).toBeNull();
});

it.each([[true, 'Captura salva.'], [false, 'Captura cancelada.']] as const)('reports capture result %s only after the callback', async (saved, message) => {
  const capture = vi.fn(async () => saved);
  const { root, contentVisible } = mount(capture);
  root.querySelector<HTMLButtonElement>('[aria-label="Capturar página"]')!.click();
  expect(capture).toHaveBeenCalledOnce();
  expect(contentVisible).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(root.querySelector('.moon-lab-panel-status')?.textContent).toBe(message));
  expect(contentVisible).toHaveBeenCalledWith(false);
});
