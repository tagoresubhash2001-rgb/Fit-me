package com.sindulis.fitmeai.notify;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import com.sindulis.fitmeai.R;

/**
 * The app's notification channels, created once at start-up. Names come from string resources, so system settings
 * show them in the phone's language. Server messages (FCM) name a channel id in their payload; reminders scheduled
 * on the device use "reminders"; the live workout notification uses "live" (silent, low importance).
 */
public final class Channels {
    public static final String REMINDERS = "reminders";
    public static final String COACH = "coach";
    public static final String UPDATES = "updates";
    public static final String LIVE = "live";

    private Channels() {}

    public static void create(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel reminders = new NotificationChannel(REMINDERS, ctx.getString(R.string.channel_reminders), NotificationManager.IMPORTANCE_HIGH);
        reminders.setDescription(ctx.getString(R.string.channel_reminders_desc));
        reminders.enableVibration(true);
        nm.createNotificationChannel(reminders);

        NotificationChannel coach = new NotificationChannel(COACH, ctx.getString(R.string.channel_coach), NotificationManager.IMPORTANCE_DEFAULT);
        coach.setDescription(ctx.getString(R.string.channel_coach_desc));
        nm.createNotificationChannel(coach);

        NotificationChannel updates = new NotificationChannel(UPDATES, ctx.getString(R.string.channel_updates), NotificationManager.IMPORTANCE_DEFAULT);
        updates.setDescription(ctx.getString(R.string.channel_updates_desc));
        nm.createNotificationChannel(updates);

        NotificationChannel live = new NotificationChannel(LIVE, ctx.getString(R.string.channel_live), NotificationManager.IMPORTANCE_LOW);
        live.setDescription(ctx.getString(R.string.channel_live_desc));
        live.setSound(null, null);
        live.enableVibration(false);
        live.setShowBadge(false);
        nm.createNotificationChannel(live);

        // Channel from 2.0.x replaced by "updates".
        nm.deleteNotificationChannel("account");
    }
}
