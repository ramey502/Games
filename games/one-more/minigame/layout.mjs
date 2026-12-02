const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rect = (x, y, width, height) => ({
  x,
  y,
  left: x,
  top: y,
  width,
  height,
  right: x + width,
  bottom: y + height,
});
export const contains = (r, x, y) => x >= r.x && x <= r.right && y >= r.y && y <= r.bottom;

export function createLayout(info) {
  const width = info.windowWidth,
    height = info.windowHeight;
  const safeTop = info.safeArea?.top || 0;
  const safeBottom = Math.max(0, height - (info.safeArea?.bottom ?? height));
  const top = Math.max(safeTop + 8, (info.capsule?.bottom || 0) + 8);
  const bottom = safeBottom + 9;
  const headerHeight = clamp(height * 0.12, 82, 108);
  const workbenchHeight = clamp(height * 0.23 - 26, 150, 186);
  const inner = width - 20;
  const workbenchY = height - bottom - workbenchHeight;
  const actionsHeight = height <= 680 ? 58 : 60;
  const gap = height <= 680 ? 16 : 18;
  const offerHeight = workbenchHeight - actionsHeight - gap;
  const offerWidth = (inner - 44) / 2;
  const choiceY = workbenchY - 36;
  const choiceHeight = offerHeight + 36;
  const choices = [
    rect(24, choiceY, offerWidth, choiceHeight),
    rect(40 + offerWidth, choiceY, offerWidth, choiceHeight),
  ];
  const actionsY = height - bottom - actionsHeight + (actionsHeight - 5 - 58) / 2;
  const actionsWidth = Math.min(324, width - 40);
  const stage = rect(10, top + headerHeight, inner, Math.max(120, workbenchY - top - headerHeight));
  const short = height - top - bottom < 650;
  const receiptWidth = Math.min(340, width - 50);
  const receiptHeight = Math.min(short ? 474 : 516, height - safeTop - safeBottom - 58);
  const receiptY = Math.max(
    safeTop + 38,
    safeTop + (height - safeTop - safeBottom - receiptHeight) / 2,
  );
  const receipt = rect((width - receiptWidth) / 2, receiptY, receiptWidth, receiptHeight);
  const resultBottom = receipt.bottom - 18;
  const secondaryWidth = Math.min(128, (receiptWidth - 62) / 2);
  const newRun = rect(width / 2 - secondaryWidth - 5, resultBottom - 44, secondaryWidth, 44);
  const share = rect(width / 2 + 5, resultBottom - 44, secondaryWidth, 44);
  const restart = rect((width - 144) / 2, share.y - 64, 144, 58);
  const panelWidth = Math.min(342, width - 28),
    panelHeight = Math.min(486, height - safeTop - safeBottom - 28);
  const panel = rect(
    (width - panelWidth) / 2,
    safeTop + (height - safeTop - safeBottom - panelHeight) / 2,
    panelWidth,
    panelHeight,
  );
  const cardH = (panelHeight - 192) / 2,
    vehicleW = (panelWidth - 38) / 2;
  return {
    width,
    height,
    top,
    bottom,
    headerHeight,
    short,
    stage,
    receipt,
    share,
    newRun,
    restart,
    dispatchPanel: panel,
    dispatchOpen: rect(14, stage.y + 2, 96, 36),
    dispatchClose: rect(panel.right - 44, panel.y + 8, 36, 36),
    dispatchStart: rect(width / 2 - 72, panel.bottom - 69, 144, 54),
    vehicle0: rect(panel.x + 14, panel.y + 62, vehicleW, cardH),
    vehicle1: rect(panel.x + 24 + vehicleW, panel.y + 62, vehicleW, cardH),
    vehicle2: rect(panel.x + 14, panel.y + 72 + cardH, vehicleW, cardH),
    vehicle3: rect(panel.x + 24 + vehicleW, panel.y + 72 + cardH, vehicleW, cardH),
    logo: rect(14, top, inner * 0.54, headerHeight * 0.67),
    earnings: rect(
      width - inner * 0.35 - 11,
      top + 2,
      inner * 0.35,
      Math.max(39, headerHeight * 0.45),
    ),
    sound: rect(16, top + headerHeight - 38, 38, 38),
    lives: rect(width - 116, top + headerHeight - 34, 99, 31),
    checkout: rect(
      (width - Math.min(230, actionsWidth)) / 2,
      actionsY,
      Math.min(230, actionsWidth),
      58,
    ),
    choices,
    choiceInfo: choices.map((choice) => {
      const w = Math.min(118, choice.width);
      return rect(choice.x + (choice.width - w) / 2, choice.bottom - 24, w, 24);
    }),
    choiceCanvasTop: 6,
    choiceCanvasHeight: choiceHeight - 32,
    shelf: rect(
      5,
      workbenchY + offerHeight + 14 - clamp(height * 0.08, 52, 72),
      width - 10,
      clamp(height * 0.08, 52, 72),
    ),
    turn: { x: width - 23, y: choiceY - 6 },
  };
}
