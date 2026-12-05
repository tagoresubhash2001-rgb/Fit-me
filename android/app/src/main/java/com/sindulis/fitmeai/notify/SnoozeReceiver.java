package com.sindulis.fitmeai.notify;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Shows a snoozed reminder again (ReminderActions.snooze). */
public class SnoozeReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        int id = intent.getIntExtra(ReminderActions.KEY_ID, (int) (System.currentTimeMillis() & 0x7fffffff));
        ReminderActions.show(ctx, id, ReminderActions.parse(intent.getStringExtra(ReminderActions.KEY_OBJECT)));
    }
}
