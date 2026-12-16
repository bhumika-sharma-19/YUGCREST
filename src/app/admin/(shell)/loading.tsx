export default function AdminRouteLoading() {
  return (
    <div className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white p-6" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="h-24 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-24 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-24 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-24 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
      </div>
      <div className="h-72 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
    </div>
  );
}
