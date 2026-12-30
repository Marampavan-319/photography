export function isIndianMobile(value:string):boolean { return /^(?:\+91|91|0)?[6-9]\d{9}$/.test(value.trim().replace(/[ ()-]/g,"")); }
export function isIndianPin(value:string):boolean { return /^[1-9]\d{5}$/.test(value.trim()); }
