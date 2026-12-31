import type { GmResponseEvent, GmResponseType, GmXmlhttpRequestOption } from '$'

/**
 * Make a cross-origin request and wait for the response.
 *
 * Tampermonkey and Violentmonkey return a promise from GM.xmlHttpRequest, but Greasemonkey 4
 * returns nothing, so that case is reported as an error.
 */
export const gmRequest = async <R extends GmResponseType = 'text'>(
  details: GmXmlhttpRequestOption<R>,
): Promise<GmResponseEvent<R>> => {
  const response = await GM.xmlHttpRequest(details)
  if (!response) throw new Error("This userscript manager doesn't return responses from GM.xmlHttpRequest")
  return response
}
