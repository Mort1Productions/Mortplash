export const supabaseUrl = "https://zzdllythqruzbxyppuxe.supabase.co";
export const publishableKey = "sb_publishable_7KKYz7WvvVRxA3IujGoDug_OLDm2of5";

// Local verification can redirect the API to an isolated test fixture.
export const apiEndpoint = import.meta.env.VITE_MORTPLASH_LOCAL_API || supabaseUrl + "/functions/v1/mortplash-web";
