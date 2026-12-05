package com.sindulis.fitmeai;

import android.content.Intent;
import android.net.Uri;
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
        showPrivacyIfAsked(getIntent());
    }

    /** Health Connect "why does this app need it" / permission usage links: show the privacy policy. */
    private boolean showPrivacyIfAsked(Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (!"androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE".equals(action)
            && !"android.intent.action.VIEW_PERMISSION_USAGE".equals(action)) return false;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(PRIVACY_URL)));
        } catch (Exception ignored) {
            // No browser: the app opens normally and Settings has the privacy link.
        }
        return true;
    }

    private static final String PRIVACY_URL = "https://fit-me1.web.app/privacy";

    @Override
    protected void onNewIntent(Intent intent) {
        if (ReminderActions.handle(this, intent)) {
            super.onNewIntent(intent);
            moveTaskToBack(true);
            return;
        }
        super.onNewIntent(intent);
        showPrivacyIfAsked(intent);
    }
}
