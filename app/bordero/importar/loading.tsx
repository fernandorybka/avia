import { BorderoBodySkeleton } from "@/components/bordero/BorderoNav";

// Each tab needs its own boundary so navigating to it renders at once (cacheComponents)
export default function Loading() {
  return <BorderoBodySkeleton />;
}
