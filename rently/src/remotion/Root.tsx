import type React from "react";
import { Composition, Folder } from "remotion";
import { RentalLoop, RENTAL_LOOP_DURATION } from "./RentalLoop";
import { COMPOSITION_ID, TEMPLATE_COMPONENTS } from "./registry";
import { FPS, HEIGHT, SAMPLE_PROPS, ShowcasePropsSchema, TEMPLATE_IDS, TEMPLATE_META, WIDTH } from "./schema";

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="ProductTemplates">
      {TEMPLATE_IDS.map((id) => (
        <Composition
          key={id}
          id={COMPOSITION_ID[id]}
          component={TEMPLATE_COMPONENTS[id]}
          schema={ShowcasePropsSchema}
          durationInFrames={TEMPLATE_META[id].durationInFrames}
          fps={FPS}
          width={WIDTH}
          height={HEIGHT}
          defaultProps={SAMPLE_PROPS}
        />
      ))}
    </Folder>
    <Folder name="Marketing">
      <Composition id="RentalLoop" component={RentalLoop} durationInFrames={RENTAL_LOOP_DURATION} fps={FPS} width={960} height={720} />
    </Folder>
  </>
);
