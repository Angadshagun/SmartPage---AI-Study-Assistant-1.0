// File: tailwind.config.js
module.exports = {
  content: ["./popup.html", "./popup.js"],
  safelist: [
    // layout, containers
    "bg-slate-50","text-slate-900","p-4","space-y-3","flex","items-center","justify-between","gap-3",
    "text-lg","font-semibold","text-xs","text-slate-500","space-y-2","text-sm","w-full","p-3","p-2",
    "border","border-slate-300","border-slate-200","rounded","rounded-lg","focus:outline-none","focus:ring-2","focus:ring-blue-500",
    "bg-white","flex-wrap","gap-2","px-3","py-2","rounded-md","font-medium",
    "max-h-72","overflow-auto","whitespace-pre-wrap","mt-2","grid","grid-cols-2","mr-2","hidden",
    // buttons and states
    "bg-blue-600","text-white","hover:bg-blue-700",
    "bg-slate-200","text-slate-800","hover:bg-slate-300",
    "bg-amber-600","hover:bg-amber-700",
    "bg-emerald-600","hover:bg-emerald-700",
    "bg-red-600","hover:bg-red-700",
    "text-blue-600","hover:underline",
    // badges/labels
    "text-emerald-700","bg-emerald-100","text-red-600","text-slate-700","text-slate-600",
    "text-[10px]"
  ],
  theme: { extend: {} },
  plugins: []
};