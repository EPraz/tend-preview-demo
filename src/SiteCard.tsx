import type { SiteContent } from "./demo/mockApi";
import { SiteFrame } from "./components/SiteFrame";

export function SiteCard({ content }: { content: SiteContent }) {
  return <SiteFrame content={content} published />;
}
