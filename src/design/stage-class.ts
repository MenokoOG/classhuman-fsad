/**
 * The class that gives an element its stage's colors. `src/styles/stages.css` defines one per stage,
 * and each sets `--c-fill` and `--c-line`. Nothing else maps a stage to a color.
 */
export const stageClass = (stageId: string): string => `stage-${stageId}`;
