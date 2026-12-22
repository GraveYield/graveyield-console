import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-[36px] w-full min-w-0 rounded-xl border border-black/[0.14] bg-white px-3.5 py-1.5 text-[13px] text-[#191919] placeholder:text-[#868686] transition-[border-color,box-shadow,background-color] duration-150 outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium hover:border-black/25 focus-visible:border-[#191919] focus-visible:ring-2 focus-visible:ring-[#191919]/15 dark:focus-visible:ring-white/15 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Input }
