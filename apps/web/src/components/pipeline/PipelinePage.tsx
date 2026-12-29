import { isSampleMode } from "./dataMode";
import { LivePipeline } from "./LivePipeline";
import { SamplePipeline } from "./SamplePipeline";

export function PipelinePage() {
  return isSampleMode() ? <SamplePipeline /> : <LivePipeline />;
}
