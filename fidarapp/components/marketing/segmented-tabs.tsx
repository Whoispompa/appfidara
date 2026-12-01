"use client";

import { Tabs } from "@base-ui/react/tabs";

type SegmentedTabsProps = {
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
};

export function SegmentedTabs({ label, options }: SegmentedTabsProps) {
  return (
    <Tabs.List
      aria-label={label}
      className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-[#F3F4F6] p-1"
    >
      {options.map((option) => (
        <Tabs.Tab
          key={option.value}
          value={option.value}
          className="min-h-9 shrink-0 rounded-[9px] px-4 text-[13px] font-extrabold text-[#4B5563] outline-none transition-colors duration-200 hover:bg-white hover:text-[#111827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48] data-[active]:bg-[#E11D48] data-[active]:text-white data-[active]:shadow-[0_3px_10px_rgba(17,24,39,0.08)] data-[active]:hover:bg-[#BE123C]"
        >
          {option.label}
        </Tabs.Tab>
      ))}
    </Tabs.List>
  );
}
