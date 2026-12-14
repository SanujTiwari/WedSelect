import ClientGalleryView from "@/components/ClientGalleryView";

export default async function ClientGalleryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ClientGalleryView expectedSlug={slug} />;
}
