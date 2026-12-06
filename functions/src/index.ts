export { healthCheck } from './health';
export { coachChat } from './ai/coach';
export { aiGenerate } from './ai/generate';
export { analyzeFoodText } from './ai/foodText';
export { analyzeFoodPhoto } from './ai/foodPhoto';
export { deleteAccount } from './account/deleteAccount';
export { exportData } from './account/exportData';
export { searchFoods } from './foods/searchFunction';
export { lookupBarcode } from './foods/barcode';
export { onUserCreated, getAccess } from './account/access';
export { startTrial, manageSubscription, createCashfreeCheckout, verifyCashfreePayment } from './billing/subscription';
export { createWebLink, redeemWebLink } from './account/webLink';
export { revenuecatWebhook, cashfreeWebhook } from './billing/webhooks';
import { trialReminders } from './billing/reminders';
import { guestCleanup } from './account/guestCleanup';

// Scheduled functions need the deploy account to manage Cloud Scheduler jobs. The deploy workflow sets
// SCHEDULED_FUNCTIONS=off until the owner grants that role (docs/DEPLOY.md, "Scheduled functions").
if (process.env.SCHEDULED_FUNCTIONS !== 'off') {
  exports.trialReminders = trialReminders;
  exports.guestCleanup = guestCleanup;
}
export { submitTestimonial, withdrawTestimonial, reviewTestimonial } from './testimonials/testimonials';
export {
  adminOverview,
  adminListUsers,
  adminGetUser,
  adminSetUserDisabled,
  adminSetRole,
  adminRevokeMySessions,
  adminSavePricing,
  adminSavePlans,
  adminSaveFeatures,
  adminSaveContent,
  adminSaveAppSettings,
  adminSaveAccess,
  adminSaveFood,
  adminReviewFoodSuggestion,
  reportAiFood,
} from './admin/admin';
export { adminAction } from './admin/control';
export { memberAction } from './member/member';
export { wearablesStatus, wearablesConnect, wearablesDisconnect, wearablesSync } from './wearables/openWearables';
export { androidDownload } from './releases/download';
