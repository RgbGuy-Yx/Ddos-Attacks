import GlobeDemo from "@/components/globe-demo";

export default function GlobeDemoPage() {
  // Covers the dashboard's dark page background below the demo section.
  return (
    <div className="min-h-dvh bg-white dark:bg-black">
      <GlobeDemo />
    </div>
  );
}
