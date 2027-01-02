export const HISTORY_PERIODS = [
  {value:"all",label:"All time"},
  {value:"1d",label:"Last 1 day"},
  {value:"7d",label:"Last 7 days"},
  {value:"1m",label:"Last 1 month"},
  {value:"3m",label:"Last 3 months"},
  {value:"6m",label:"Last 6 months"},
  {value:"1y",label:"Last 1 year"},
] as const;
export type HistoryPeriod = typeof HISTORY_PERIODS[number]["value"];
// A rolling day/week is 24h/7 days. Month/year cutoffs use calendar months,
// clamped to the last day in the target month, in India Standard Time.
export function historyCutoff(period:HistoryPeriod,now=Date.now()):number|undefined{
  if(period==="all")return undefined;
  if(period==="1d"||period==="7d")return now-(period==="1d"?1:7)*86400000;
  const months=period==="1y"?12:parseInt(period,10),offset=330*60000;
  const date=new Date(now+offset),day=date.getUTCDate();
  date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()-months);
  const end=new Date(date.getTime());end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0);
  date.setUTCDate(Math.min(day,end.getUTCDate()));return date.getTime()-offset;
}
export function matchesHistoryPeriod(timestamp:string,period:HistoryPeriod,now=Date.now()):boolean{
  if(period==="all")return true;
  const time=Date.parse(timestamp),cutoff=historyCutoff(period,now);
  return Number.isFinite(time)&&cutoff!==undefined&&time>=cutoff&&time<=now;
}
