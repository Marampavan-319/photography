import type { CartItem, UploadedCustomerPhoto } from "@/types/store";

export type CartPhotoTarget = { cartItemId:string; groupId?:string; index:number };

/** Never convert Drive submissions or change the number/order of uploaded photos. */
export function getCartPhotos(item: CartItem, groupId?: string): UploadedCustomerPhoto[] {
  if (groupId !== undefined) {
    const group = item.uploadedPhotos?.find(group => group.groupId === groupId);
    return group && !group.googleDriveLink && group.submissionType !== "drive" ? group.photos : [];
  }
  return !item.googleDriveLink && item.uploadedPhoto ? [item.uploadedPhoto] : [];
}
export function getCartPhoto(lines: readonly CartItem[], target: CartPhotoTarget): UploadedCustomerPhoto | undefined {
  if (!Number.isInteger(target.index) || target.index < 0) return;
  const item = lines.find(line => line.cartItemId === target.cartItemId);
  return item ? getCartPhotos(item, target.groupId)[target.index] : undefined;
}
export function replaceCartPhotoAt(lines: CartItem[], target: CartPhotoTarget, photo: UploadedCustomerPhoto): CartItem[] {
  if (!getCartPhoto(lines, target)) return lines;
  return lines.map(item => {
    if (item.cartItemId !== target.cartItemId) return item;
    if (target.groupId === undefined) return {...item, uploadedPhoto: photo};
    return {...item,uploadedPhotos:item.uploadedPhotos!.map(group => group.groupId === target.groupId
      ? {...group,photos:group.photos.map((existing,index)=>index === target.index ? photo : existing)} : group)};
  });
}
