// A page inside our own site ("/dashboard?tab=x"), never an outside address
export const SITE_PATH = /^\/(?![/\\])\S*$/;

// Who a broadcast goes to. 'app' is Android and iPhone together.
export const AUDIENCES = Object.freeze(['all', 'web', 'app', 'android', 'ios']);
