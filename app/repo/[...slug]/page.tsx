import { RepoReader } from "@/components/repo-reader";

export const dynamic = "force-dynamic";

export default async function RepoPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const fullName = decodeURIComponent(slug.join("/"));
  return <RepoReader fullName={fullName} />;
}
