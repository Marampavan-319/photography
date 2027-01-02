import { HISTORY_PERIODS,type HistoryPeriod } from "@/lib/customer-history-period";
export function HistoryPeriodSelect({value,onChange,className}:{value:HistoryPeriod;onChange:(value:HistoryPeriod)=>void;className:string}){
  return <label className="block min-w-0 text-xs font-semibold text-primary">Time period<select aria-label="Time period" value={value} onChange={e=>onChange(e.target.value as HistoryPeriod)} className={className+" mt-1"}>{HISTORY_PERIODS.map(item=><option value={item.value} key={item.value}>{item.label}</option>)}</select></label>;
}
