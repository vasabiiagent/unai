import {handler} from "./_payments.mjs";
export const onRequest = context=>handler(context,"verify");
