// File: tailwind.config.js (add "mr-2" if missing)
module.exports = {
  content: ["./popup.html", "./popup.js"],
  safelist: [
    "bg-slate-50","text-slate-900","p-4","space-y-3","flex","items-center","justify-between",
    "text-lg","font-semibold","text-xs","text-slate-500","space-y-2","text-sm","w-full","p-3",
    "border","border-slate-300","rounded-lg","focus:outline-none","focus:ring-2","focus:ring-blue-500",
    "bg-white","flex-wrap","gap-2","px-3","py-2","rounded-md","font-medium","bg-blue-600","text-white",
    "hover:bg-blue-700","bg-slate-200","text-slate-800","hover:bg-slate-300",
    "bg-amber-600","hover:bg-amber-700",
    "border-slate-200","max-h-72","overflow-auto",
    "text-emerald-700","bg-emerald-100","text-red-600","text-slate-700",
    "text-blue-600","hover:underline",
    "mr-2"
  ],
  theme: { extend: {} },
  plugins: []
};