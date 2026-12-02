import { cn } from "@/lib/utils";

function MainContent({ children, className }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={cn(
        "flex-1 overflow-y-auto bg-background p-4 focus:outline-none md:p-6",
        className
      )}
    >
      <div className="mx-auto w-full max-w-[1600px] space-y-6">{children}</div>
    </main>
  );
}

export { MainContent };
