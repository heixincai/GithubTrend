import { MobileRepoPage } from "@/components/mobile/mobile-repo-page";

export function generateStaticParams() {
  return [{ slug: ["index"] }];
}

export default function RepoPage() {
  return <MobileRepoPage />;
}
