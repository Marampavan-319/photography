// Runtime cache of approved college names, populated only from Supabase.
export const COLLEGE_NAMES:string[]=[];
export function replaceCollegeNames(names:readonly string[]){COLLEGE_NAMES.splice(0,COLLEGE_NAMES.length,...names);}
