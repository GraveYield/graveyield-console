import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-[12.5px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#191919]/20",
  {
    variants: {
      variant: {
        default:
          "bg-[#191919] text-white hover:bg-[#333333]",
        destructive:
          "bg-[#8C2323] text-white hover:bg-[#751C1C]",
        outline:
          "border border-black/[0.18] bg-white text-[#191919] hover:border-black/35 hover:bg-[#F5F5F5]",
        secondary:
          "border border-black/[0.09] bg-[#F5F5F5] text-[#191919] hover:bg-[#EAEAEA]",
        ghost:
          "text-[#575757] hover:bg-[#F5F5F5] hover:text-[#191919]",
        link: "text-[#191919] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[34px] px-4 py-1.5",
        sm: "h-[30px] gap-1.5 px-3 text-xs",
        lg: "h-10 px-5 text-[13px]",
        icon: "size-[34px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
