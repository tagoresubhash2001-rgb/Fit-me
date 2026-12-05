package com.sindulis.fitmeai;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.sindulis.fitmeai.notify.Channels;
import com.sindulis.fitmeai.notify.NotifyPlugin;
import com.sindulis.fitmeai.notify.ReminderActions;
import com.sindulis.fitmeai.steps.StepsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StepsPlugin.class); // steps, health fallback, updater
        registerPlugin(NotifyPlugin.class); // reminder buttons, live workout notification
        Channels.create(this);
        // A reminder button such as "Add 250 ml" started the app: save the tap and go straight back.
        boolean background = ReminderActions.handle(this, getIntent());
        super.onCreate(savedInstanceState);
        if (background) moveTaskToBack(true);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        if (ReminderActions.handle(this, intent)) {
            super.onNewIntent(intent);
            moveTaskToBack(true);
            return;
        }
        super.onNewIntent(intent);
    }
}
