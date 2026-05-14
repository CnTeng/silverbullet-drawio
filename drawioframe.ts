type Syscaller = (name: string, ...args: unknown[]) => Promise<unknown>;

declare const syscall: Syscaller;

function getIframe(): HTMLIFrameElement {
  const element = document.getElementById("drawioiframe");
  if (!(element instanceof HTMLIFrameElement)) {
    throw new Error("Draw.io iframe not found");
  }
  return element;
}

const iframe = getIframe();
iframe.setAttribute("frameborder", "0");

const SVG_EXPORT_PREFIX = "data:image/svg+xml;base64,";
let filePath = iframe.getAttribute("drawio-path") ?? "";

function encodeText(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function decodeText(data: BufferSource): string {
  return new TextDecoder().decode(data);
}

function decodeSvgExport(dataUrl: string): Uint8Array {
  const raw = dataUrl.startsWith(SVG_EXPORT_PREFIX)
    ? dataUrl.slice(SVG_EXPORT_PREFIX.length)
    : dataUrl.slice(dataUrl.indexOf(",") + 1);
  return encodeText(atob(raw));
}

async function closePanel(): Promise<void> {
  window.removeEventListener("message", receive);
  await syscall("editor.reloadUI");
  await syscall("editor.hidePanel", "modal");
}

function postToIframe(message: unknown): void {
  iframe.contentWindow?.postMessage(JSON.stringify(message), "*");
}

async function loadSvg(path: string): Promise<string> {
  return decodeText((await syscall("space.readDocument", path)) as BufferSource);
}

async function saveSvg(dataUrl: string): Promise<void> {
  await syscall("space.writeDocument", filePath, decodeSvgExport(dataUrl));
}

async function receive(evt: MessageEvent<string>): Promise<void> {
  if (!evt.data) return;

  let msg: {
    event?: string;
    data?: string;
    xml?: string;
    exit?: boolean;
  };
  try {
    msg = JSON.parse(evt.data) as typeof msg;
  } catch {
    return;
  }

  switch (msg.event) {
    case "configure":
      postToIframe({
        action: "configure",
        config: {
          defaultFonts: ["Humor Sans", "Helvetica", "Times New Roman"],
        },
      });
      return;
    case "init": {
      const data = await loadSvg(filePath);
      postToIframe({ action: "load", autosave: 1, xml: data });
      return;
    }
    case "export":
      if (msg.data) {
        await saveSvg(msg.data);
      }
      return;
    case "autosave":
    case "save":
      if (msg.xml) {
        postToIframe({
          action: "export",
          format: "xmlsvg",
          xml: msg.xml,
          spin: "Updating page",
        });
        postToIframe({
          action: "status",
          messageKey: "allChangesSaved",
          modified: false,
        });
      }
      if (msg.exit) {
        await closePanel();
      }
      return;
    case "exit":
      await closePanel();
      return;
    default:
      return;
  }
}

window.addEventListener("message", receive);
