import FeaturedTour from "@/components/listings/FeaturedTour";

// TEMPORARY preview-only page to review FeaturedTour. Remove before merge.
export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <FeaturedTour title="ShopTrack BD" categoryId="websites" price={1800} />
    </div>
  );
}
