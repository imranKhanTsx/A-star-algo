import { Application, Graphics } from "pixi.js";
import { findConnectorPath, Point, Rect, buildCandidateGrid} from "./pathFinding2";
import { drawCandidateGrid } from "./visual";

const NODE_WIDTH = 100;
const NODE_HEIGHT = 60;
const addNodeButton = document.getElementById("addNode") as HTMLButtonElement;


(async () => {
  const app = new Application();
  await app.init({ background: "#1099bb", resizeTo: window });
  document.getElementById("pixi-container")!.appendChild(app.canvas);
  const obstacles: Rect[] = [];

  addNodeButton.addEventListener("click", () => {
    const newNode = createNode(400, 300, NODE_WIDTH, NODE_HEIGHT, 0x66ffcc);
    app.stage.addChild(newNode);
    obstacles.push(newNode);
    updateConnector();
  });

  const nodeA = createNode(200, 300, NODE_WIDTH, NODE_HEIGHT, 0xffcc66);
  const nodeB = createNode(600, 200, NODE_WIDTH, NODE_HEIGHT, 0x66ccff);
  app.stage.addChild(nodeA, nodeB);

  const debugLayer = new Graphics();
  app.stage.addChild(debugLayer);

  obstacles.push(nodeA);
  obstacles.push(nodeB);


  const connector = new Graphics();
  app.stage.addChild(connector);

  function updateConnector() {
    connector.clear();

    // Main line (white)
    connector.lineStyle(4, 0xffffff, 1);

    const start: Point = { x: nodeA.x + NODE_WIDTH / 2 + 5, y: nodeA.y }; // small +1 so it's outside
    const end: Point = { x: nodeB.x - NODE_WIDTH / 2 - 5, y: nodeB.y };



    // // Compute middle points for a "step" (orthogonal) line
    // const midX = (startX + endX) / 2;

    // connector.moveTo(startX, startY);
    // connector.lineTo(midX, startY); // horizontal
    // connector.lineTo(midX, endY);   // vertical
    // connector.lineTo(endX, endY);   // horizontal to end
    // connector.stroke();

    // const candidates = buildCandidateGrid(obstacles, start, end);
    // drawCandidateGrid(debugLayer, candidates);


    const path = findConnectorPath(start, end, obstacles);
    // console.log("Path:", path);
    connector.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < path.length; i++) {
      connector.lineTo(path[i].x, path[i].y);
    }
    connector.stroke();

    drawArrowhead(end.x, end.y, path[path.length - 2].x, path[path.length - 2].y);
  }

  function drawArrowhead(x: number, y: number, prevX: number, prevY: number) {
    let angle = Math.atan2(y - prevY, x - prevX);
    const size = 12;

    connector.beginFill(0xffffff);
    connector.moveTo(x, y);
    connector.lineTo(
      x - size * Math.cos(angle - Math.PI / 6),
      y - size * Math.sin(angle - Math.PI / 6)
    );
    connector.lineTo(
      x - size * Math.cos(angle + Math.PI / 6),
      y - size * Math.sin(angle + Math.PI / 6)
    );
    connector.lineTo(x, y);
    connector.endFill();
  }

  function createNode(x: number, y: number, w: number, h: number, color: number) {
    const node = new Graphics();
    node.beginFill(color);
    node.drawRoundedRect(-w / 2, -h / 2, w, h, 10);
    node.endFill();
    node.x = x;
    node.y = y;
    node.interactive = true;
    node.cursor = "pointer";

    let dragging = false;

    node
      .on("pointerdown", () => (dragging = true))
      .on("pointerup", () => (dragging = false))
      .on("pointerupoutside", () => (dragging = false))
      .on("pointermove", (e) => {
        if (dragging && node.parent) {
          const pos = e.data.getLocalPosition(node.parent);
          node.position.set(pos.x, pos.y);
          updateConnector();
        }
      });

    return node;
  }

  updateConnector();
})();
