import * as React from "react"

import { cn } from "@/lib/utils"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border-0 bg-white text-[#191919] shadow-[0_2px_6px_rgba(25,25,25,0.09),0_12px_32px_-4px_rgba(25,25,25,0.16)] transition-[box-shadow,background-color] duration-200 dark:bg-[#161619] dark:text-[#F4F4F5] dark:shadow-[0_3px_8px_rgba(0,0,0,0.65),0_16px_38px_-6px_rgba(0,0,0,0.88),0_0_0_1px_rgba(255,255,255,0.09)]",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-center gap-1 border-b border-black/[0.07] px-5 py-4 has-data-[slot=card-action]:grid-cols-[1fr_auto] dark:border-white/[0.08]",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("text-[14.5px] font-medium leading-snug tracking-[-0.015em] text-[#191919] dark:text-[#F4F4F5]", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-[12.5px] leading-relaxed text-[#575757] dark:text-[#A1A1AA]", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("p-5", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center border-t border-black/[0.07] px-5 py-3.5 dark:border-white/[0.08]", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
