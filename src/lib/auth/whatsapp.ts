import { WhatsAppDeliveryError } from "./errors";

export async function sendOwnerLoginCode(
  phone: string,
  code: string,
): Promise<void> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_API_VERSION;
  const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME;
  const language = process.env.WHATSAPP_OTP_TEMPLATE_LANGUAGE ?? "en";

  if (
    !accessToken ||
    !phoneNumberId ||
    !apiVersion ||
    !templateName ||
    !/^v\d+\.\d+$/.test(apiVersion)
  ) {
    throw new WhatsAppDeliveryError(
      "WhatsApp OTP delivery is not configured",
    );
  }

  let response: Response;
  try {
    response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: phone,
          type: "template",
          template: {
            name: templateName,
            language: { code: language },
            components: [
              {
                type: "body",
                parameters: [{ type: "text", text: code }],
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
  } catch {
    throw new WhatsAppDeliveryError("WhatsApp OTP delivery failed");
  }

  if (!response.ok) {
    throw new WhatsAppDeliveryError(
      `WhatsApp OTP delivery failed with status ${response.status}`,
    );
  }
}
