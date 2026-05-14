import {
  asset,
  editor,
  markdown,
  space,
  system,
} from "@silverbulletmd/silverbullet/syscalls";
import { resolveMarkdownLink } from "@silverbulletmd/silverbullet/lib/resolve";
import {
  encodePageURI,
  getPathExtension,
  isValidPath,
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
  return resolveMarkdownLink(pageName, decodeURI(diagramRef));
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
  const currentPath = await editor.getCurrentPath();
  const defaultPath = resolveMarkdownLink(
    currentPath,
    ensureExtension(selectedText || "diagram"),
  );

  let desiredFilePath = await editor.prompt(
    "Enter a diagram name:",
    defaultPath,
  );
  if (desiredFilePath === undefined) return false;

  desiredFilePath = desiredFilePath.trim();
  if (!isValidPath(desiredFilePath)) {
    await editor.flashNotification("Invalid target filename or path", "error");
    return false;
  }

  const filePath = await confirmDiagramPath(desiredFilePath, currentPath);
  if (!filePath) return false;

  await writeEmptySvgFile(filePath);
  await insertAttachment(from, to, filePath);
}

function ensureExtension(name: string): string {
  const ext = getPathExtension(name as Path);
  if (ext === SVG_EXTENSION) return name;
  editor.flashNotification("No extension provided, svg chosen", "info");
  return `${name}.${SVG_EXTENSION}`;
}

async function confirmDiagramPath(
  desiredFilePath: string,
  currentPath: string,
): Promise<string | undefined> {
  while (true) {
    if (!(await space.fileExists(desiredFilePath))) {
      return desiredFilePath;
    }

    let confirmedFilePath = await editor.prompt(
      "A file with that name already exists, keep the same name to replace it, or rename your file",
      resolveMarkdownLink(currentPath, ensureExtension(desiredFilePath)),
    );
    if (confirmedFilePath === undefined) {
      await editor.flashNotification("Diagram creation cancelled", "info");
      return undefined;
    }

    confirmedFilePath = confirmedFilePath.trim();
    if (!isValidPath(confirmedFilePath)) {
      await editor.flashNotification(
        "Invalid target filename or path",
        "error",
      );
      return undefined;
    }

    if (confirmedFilePath === desiredFilePath) {
      return desiredFilePath;
    }

    desiredFilePath = confirmedFilePath;
  }
}

async function writeEmptySvgFile(filePath: string): Promise<void> {
  const sample = await asset.readAsset(PLUG_NAME, EMPTY_SVG_ASSET);
  await space.writeDocument(filePath, new TextEncoder().encode(atob(sample)));
}

async function insertAttachment(
  from: number,
  to: number,
  filePath: string,
): Promise<void> {
  const link = `![${filePath}](${encodePageURI(filePath)})`;
  await editor.replaceRange(from, to, link);
  await openDrawIoPanel(filePath);
}

export async function createDiagramAsAttachment(): Promise<void | false> {
  return createDiagram();
}
