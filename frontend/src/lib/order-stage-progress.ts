import type { CustomerOrder, OrderStageEvent } from "@/types/store";

const isStage=(value:unknown):value is number=>typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<=8;
const isTimestamp=(value:unknown):value is string=>typeof value==="string"&&/T\d{2}:\d{2}/.test(value)&&Number.isFinite(Date.parse(value));

export function normalizeOrderStageEvents(value:unknown):OrderStageEvent[]{
  if(!Array.isArray(value))return [];
  return value.flatMap<OrderStageEvent>(entry=>{
    if(!entry||typeof entry!=="object"||!isStage(entry.toStage)||!isTimestamp(entry.at))return [];
    if(entry.kind==="placed"&&entry.toStage===0)return [{kind:"placed",toStage:0,at:entry.at} satisfies OrderStageEvent];
    if(entry.kind==="recorded")return [{kind:"recorded",toStage:entry.toStage,at:entry.at} satisfies OrderStageEvent];
    if(!isStage(entry.fromStage))return [];
    if(entry.kind==="advance"&&entry.fromStage<entry.toStage||entry.kind==="revert"&&entry.fromStage>entry.toStage){
      return [{kind:entry.kind,fromStage:entry.fromStage,toStage:entry.toStage,at:entry.at} satisfies OrderStageEvent];
    }
    return [];
  });
}

type ProgressOrder=Pick<CustomerOrder,"createdAt"|"stageHistory"|"stageEvents">;
export function orderStageEvents(order:ProgressOrder):OrderStageEvent[]{
  const events=normalizeOrderStageEvents(order.stageEvents);
  if(events.length)return events;
  const history={...order.stageHistory};
  if(!isTimestamp(history[0])&&isTimestamp(order.createdAt))history[0]=order.createdAt;
  return Object.entries(history).flatMap(([key,at])=>{
    const stage=Number(key);
    if(!isStage(stage)||!isTimestamp(at))return [];
    return [{kind:stage===0?"placed":"recorded",toStage:stage,at} satisfies OrderStageEvent];
  }).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
}

export function stageTimestamp(order:ProgressOrder,stage:number):string|undefined{
  const events=orderStageEvents(order);
  for(let index=events.length-1;index>=0;index--){
    if(events[index].toStage===stage)return events[index].at;
  }
  return undefined;
}

export function formatStageTimestamp(value?:string):string{
  if(!isTimestamp(value))return "";
  return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit",second:"2-digit",hour12:true}).format(new Date(value))+" IST";
}

export function stageEventLabel(event:OrderStageEvent,labels:readonly string[]):string{
  const target=labels[event.toStage];
  if(event.kind==="revert")return "Reverted from "+labels[event.fromStage!] +" to "+target;
  if(event.kind==="advance")return "Advanced to "+target;
  return target;
}
