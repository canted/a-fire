/** Explicit mutation inventory. New application capabilities are denied until reviewed. */
export function demoMutationAllowed(method: string, path: string) {
  const rules: Array<[string, RegExp]> = [
    ["POST", /^\/api\/v1\/projects$/],
    ["PATCH", /^\/api\/v1\/projects\/\d+$/],
    ["POST", /^\/api\/v1\/projects\/\d+\/entries$/],
    ["PATCH", /^\/api\/v1\/projects\/\d+\/entries\/\d+(?:\/project)?$/],
    ["DELETE", /^\/api\/v1\/projects\/\d+\/entries\/\d+$/],
    ["POST", /^\/api\/v1\/projects\/\d+\/entries\/\d+\/share-draft$/],
    ["POST", /^\/api\/v1\/projects\/\d+\/(?:reply-keeps\/\d+|keep)$/],
    ["POST", /^\/api\/v1\/entries\/\d+\/(?:publish|withdraw|audio-comments|replies)$/],
    ["PUT", /^\/api\/v1\/entries\/\d+\/content$/],
    ["PATCH", /^\/api\/v1\/entries\/\d+\/(?:project|feedback-request|audio-comments\/\d+)$/],
    ["DELETE", /^\/api\/v1\/entries\/\d+$/],
    ["PATCH", /^\/api\/v1\/entries\/\d+\/replies\/\d+$/],
    ["POST", /^\/api\/v1\/entries\/\d+\/replies\/\d+\/publish$/],
    ["POST", /^\/api\/v1\/uploads(?:\/\d+\/(?:attach|variants))?$/],
    ["POST", /^\/api\/v1\/auth\/media$/],
    ["POST", /^\/api\/v1\/entries\/\d+\/seen$/],
    ["POST", /^\/api\/v1\/notifications\/(?:seen|seen-through)$/],
    ["POST", /^\/api\/v1\/unseen\/seen-all$/],
    ["POST", /^\/api\/v1\/introductions\/seen$/],
    ["POST", /^\/api\/v1\/link-previews\/resolve$/],
    ["POST", /^\/api\/v[12]\/rooms\/\d+\/(?:visit|chat\/drafts|chat\/messages|chat\/messages\/seen|chat\/entry-links)$/],
    ["DELETE", /^\/api\/v2\/rooms\/\d+\/chat\/drafts\/\d+$/],
    ["POST", /^\/api\/v2\/rooms\/\d+\/chat\/messages\/\d+\/(?:replies|replies\/seen|save-entry|request-save)$/],
    ["PATCH", /^\/api\/v2\/rooms\/\d+\/chat\/messages\/\d+\/replies\/\d+$/],
    ["POST", /^\/api\/v2\/rooms\/\d+\/chat\/messages\/\d+\/replies\/\d+\/publish$/],
  ]
  return rules.some(([verb, pattern]) => verb === method && pattern.test(path))
}
