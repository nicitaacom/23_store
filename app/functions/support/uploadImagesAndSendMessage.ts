import { TI18nFunction } from "@/ts/types/i18n/TI18nFunction"
import { getSupportImageBucketAndFolder } from "../uploadImageFolder"
import { getTimestampFileName } from "./image/getTimestampFileName"
import { sendMessageFn } from "./sendMessageFn"
import { uploadImageFn } from "../uploadImageFn"
import useToast from "@/store/ui/useToast"

export async function uploadImagesAndSendMessage(
  t: TI18nFunction,
  messageBody: string,
  userId: string,
  image: File | null,
) {
  const toast = useToast.getState()
  let imageUrl: string | null = null

  if (image) {
    const response = await uploadImageFn({
      t,
      imageFile: image,
      ...getSupportImageBucketAndFolder(),
      fileName: getTimestampFileName(image.name),
    })
    if (response === undefined) {
      toast.show("error", t("support.error.uploading_image"), t("support.error.uploading_image_body"))
      return false
    }
    if (typeof response === "string") {
      console.error("Support image upload failed", response)
      toast.show("error", t("support.error.uploading_image"), t("support.error.uploading_image_body"))
      return false
    }

    imageUrl = response.publicUrl
  }
  return sendMessageFn(t, messageBody, userId, imageUrl)
}
