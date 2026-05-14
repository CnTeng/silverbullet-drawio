import {
  asset,
  editor,
  markdown,
  space,
  system,
} from "@silverbulletmd/silverbullet/syscalls";
import type { SlashCompletions } from "@silverbulletmd/silverbullet/type/client";
import { resolveMarkdownLink } from "@silverbulletmd/silverbullet/lib/resolve";
import {
  getPathExtension,
  type Path,
} from "@silverbulletmd/silverbullet/lib/ref";
import {
  collectNodesOfType,
  findNodeOfType,
  renderToText,
} from "@silverbulletmd/silverbullet/lib/tree";

const PLUG_NAME = "drawio";
const DRAWIO_FRAME_ASSET = "dist/assets/drawioframe.js";
const EMPTY_SVG_ASSET = "assets/sample.svg.base64";
const DEFAULT_EDITOR_URL =
  "https://embed.diagrams.net/?embed=1&spin=1&proto=json&configure=1";
const SVG_EXTENSION = "svg";

async function getEditorUrl(): Promise<string> {
  const userConfig = await system.getConfig("drawio", {});
  return userConfig?.editorUrl ?? DEFAULT_EDITOR_URL;
}

async function listSvgAttachments(text: string): Promise<string[]> {
  const tree = await markdown.parseMarkdown(text);
  return collectNodesOfType(tree, "Image")
    .map((imageNode) => findNodeOfType(imageNode, "URL"))
    .filter((urlNode): urlNode is NonNullable<typeof urlNode> => !!urlNode)
    .map((urlNode) => renderToText(urlNode))
    .filter((path) => getPathExtension(path as Path) === SVG_EXTENSION);
}

function resolveDiagramPath(pageName: string, diagramRef: string): string {
  return resolveMarkdownLink(pageName, diagramRef);
}

async function openDrawIoPanel(diagramPath: string): Promise<void> {
  const script = await asset.readAsset(PLUG_NAME, DRAWIO_FRAME_ASSET);
  const editorUrl = await getEditorUrl();

  await editor.showPanel(
    "modal",
    1,
    `
      <style>
        iframe {
          border: 0;
          position: fixed;
          inset: 0; /* shorthand for top/left/right/bottom: 0 */
          width: 100%;
          height: 100%;
        }
      </style>
      <div>
        <iframe 
          id="drawioiframe" 
          src="${editorUrl}&saveAndExit=1&noSaveBtn=1&noExitBtn=1" 
          drawio-path="${diagramPath}">
        </iframe>
      </div>
    `,
    script,
  );
}

export async function editDrawioDiagram() {
  const pageName = await editor.getCurrentPage();
  const text = await editor.getText();
  const matches = await listSvgAttachments(text);

  if (matches.length === 0) {
    editor.flashNotification("No svg diagrams attached to this page!", "error");
    return;
  }

  const selectedDiagram = (
    await editor.filterBox(
      "Edit",
      matches.map((name) => ({ name, description: "" })),
      "",
      "Select an SVG diagram",
    )
  )?.name;

  if (!selectedDiagram) {
    await editor.flashNotification("No diagram selected!", "error");
    return;
  }

  await openDrawIoPanel(resolveDiagramPath(pageName, selectedDiagram));
}

async function createDiagram(): Promise<void | false> {
  const { from, to, text: selectedText } = await editor.getSelection();
  let diagramName = await editor.prompt(
    "Enter a diagram name:",
    selectedText || "",
  );
  if (!diagramName) return false;

  const pageName = await editor.getCurrentPage();
  diagramName = ensureExtension(diagramName);
  const filePath = resolveDiagramPath(pageName, diagramName);

  if (await fileAlreadyExists(filePath)) {
    return false;
  }

  await writeEmptySvgFile(filePath);
  await insertAttachment(from, to, diagramName, filePath);
}

function ensureExtension(name: string): string {
  const ext = getPathExtension(name as Path);
  if (ext === SVG_EXTENSION) return name;
  editor.flashNotification("No extension provided, svg chosen", "info");
  return `${name}.${SVG_EXTENSION}`;
}

async function fileAlreadyExists(filePath: string): Promise<boolean> {
  if (await space.fileExists(filePath)) {
    const overwrite = await editor.confirm(
      "File already exists! Do you want to overwrite?",
    );
    return !overwrite;
  }
  return false;
}

async function writeEmptySvgFile(filePath: string): Promise<void> {
  const sample = await asset.readAsset(PLUG_NAME, EMPTY_SVG_ASSET);
  await space.writeFile(filePath, new TextEncoder().encode(atob(sample)));
}

async function insertAttachment(
  from: number,
  to: number,
  name: string,
  filePath: string,
): Promise<void> {
  const link = `![${name}](${name})`;
  await editor.replaceRange(from, to, link);
  await openDrawIoPanel(filePath);
}

export async function createDiagramAsAttachment(): Promise<void | false> {
  return createDiagram();
}

export function snippetSlashComplete(): SlashCompletions {
  return {
    options: [
      {
        label: "drawio",
        detail: "Create a new SVG diagram",
        invoke: "drawio.createDiagramAsAttachment",
      },
    ],
  };
}
