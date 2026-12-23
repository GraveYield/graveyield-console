import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-[13.5px] font-medium tracking-[-0.01em] transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#121214]/25 dark:focus-visible:ring-white/25",
  {
    variants: {
      variant: {
        default:
          "bg-[#121214] text-white shadow-[0_2px_6px_rgba(0,0,0,0.16)] hover:bg-[#222226]",
        destructive:
          "bg-[#8C2323] text-white shadow-[0_2px_6px_rgba(140,35,35,0.22)] hover:bg-[#751C1C]",
        outline:
          "border border-black/[0.15] bg-white text-[#121214] hover:border-black/30 hover:bg-[#F6F6F4]",
        secondary:
          "border border-black/[0.08] bg-[#EFEFEC] text-[#121214] hover:bg-[#ECECE8]",
        ghost:
          "text-[#525258] hover:bg-[#EFEFEC] hover:text-[#121214]",
        link: "text-[#121214] underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default: "h-[38px] px-4.5 py-1.5",
        sm: "h-[34px] gap-1.5 px-3.5 text-[13px]",
        lg: "h-11 px-6 text-[14.5px]",
        icon: "size-[38px]",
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
