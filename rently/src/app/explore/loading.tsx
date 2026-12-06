import { Container } from "@/components/ui-kit";
import { ProductCardSkeleton } from "@/components/product-card";

export default function Loading() {
  return (
    <Container className="py-12">
      <div className="h-9 w-64 animate-pulse rounded-full bg-muted" />
      <div className="mt-3 h-4 w-40 animate-pulse rounded-full bg-muted" />
      <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </Container>
  );
}
