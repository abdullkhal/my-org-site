// Shared by Express, the operator preflight and the private Edge check.
// Emit only booleans. A settings response may contain provider-specific data.
export function authPolicy(settings) {
  const external = settings?.external;
  const directSignupClosed = settings?.disable_signup === true;
  const emailOnly =
    external?.email === true &&
    Object.entries(external).every(
      ([key, value]) => key === "email" || value === false,
    ) &&
    !settings.saml_enabled &&
    !settings.passkeys_enabled;
  return { directSignupClosed, emailOnly };
}
export function privateBucket(bucket) {
  return (
    bucket?.id === "piik-photos" &&
    bucket.public === false &&
    bucket.file_size_limit === 350000 &&
    Array.isArray(bucket.allowed_mime_types) &&
    bucket.allowed_mime_types.length === 1 &&
    bucket.allowed_mime_types[0] === "image/webp"
  );
}
