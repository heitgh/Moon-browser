import { BrowserWindow, Menu, app, type MenuItemConstructorOptions } from "electron";
import { type ZoomAction } from "./interface-zoom.js";

export interface ApplicationMenuActions {
  /**
   * A janela de origem vem no parâmetro de propósito: abrir sempre o perfil
   * padrão a partir de uma janela de convidado ou de outro perfil seria
   * vazamento de isolamento.
   */
  readonly onNewWindow: (window: BrowserWindow) => void;
  readonly onNewPrivateWindow: (window: BrowserWindow) => void;
  readonly onPageZoom: (window: BrowserWindow, action: ZoomAction) => void;
  /**
   * Recarregar tem de atingir a **página**, não a janela. O `role: "reload"` do
   * Electron recarrega o `webContents` da janela, que aqui é a shell do Moon:
   * Ctrl+R jogaria fora o estado da interface e deixaria o site intacto.
   */
  readonly onReloadPage: (window: BrowserWindow, bypassCache: boolean) => void;
  readonly onResources?: (window: BrowserWindow) => void;
}

/** O menu entrega a janela do item clicado, ou a janela em foco. */
function hostWindow(window: Electron.BaseWindow | undefined): BrowserWindow | null {
  return window ? BrowserWindow.fromId(window.id) : BrowserWindow.getFocusedWindow();
}

export function installApplicationMenu(actions: ApplicationMenuActions): void {
  const zoomItem = (label: string, accelerator: string, action: ZoomAction): MenuItemConstructorOptions => ({
    label, accelerator,
    click: (_item, window) => { const host = hostWindow(window); if (host) actions.onPageZoom(host, action); }
  });
  const reloadItem = (label: string, accelerator: string, bypassCache: boolean): MenuItemConstructorOptions => ({
    label, accelerator,
    click: (_item, window) => { const host = hostWindow(window); if (host) actions.onReloadPage(host, bypassCache); }
  });
  const template: MenuItemConstructorOptions[] = [
    { label: app.name, submenu: [
      { label: "Nova janela", accelerator: "CmdOrCtrl+N", click: (_item, window) => { const host = hostWindow(window); if (host) actions.onNewWindow(host); } },
      { label: "Nova janela anônima", accelerator: "CmdOrCtrl+Shift+N", click: (_item, window) => { const host = hostWindow(window); if (host) actions.onNewPrivateWindow(host); } },
      { id: "moon-resources", label: "Recursos", accelerator: "CmdOrCtrl+Shift+E", click: (_item, window) => { const host = hostWindow(window); if (host) actions.onResources?.(host); } },
      { type: "separator" }, { role: "about" }, { type: "separator" }, { role: "quit" }
    ] },
    { label: "Editar", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }] },
    { label: "Visualizar", submenu: [
      reloadItem("Recarregar", "CmdOrCtrl+R", false),
      reloadItem("Recarregar ignorando o cache", "CmdOrCtrl+Shift+R", true),
      { role: "toggleDevTools" }, { type: "separator" },
      zoomItem("Restaurar página (100%)", "CommandOrControl+0", "reset"),
      zoomItem("Aumentar página", "CommandOrControl+=", "in"),
      zoomItem("Diminuir página", "CommandOrControl+-", "out"),
      { role: "togglefullscreen" }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
