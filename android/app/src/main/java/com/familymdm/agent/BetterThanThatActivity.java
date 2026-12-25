package com.familymdm.agent;

import android.app.Activity;
import android.os.Bundle;

import com.familymdm.agent.sitepolicy.BadSearch;

/** "Oh come on, you're better than that." Over any browser, after a bad search. Closing it takes the browser one page back, away from what was found. */
public class BetterThanThatActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Stage s = Stage.plain(this).icon(R.drawable.ic_shield_line);
        s.title(BadSearch.TITLE);
        s.text(BadSearch.LINE);
        s.main("OK", v -> away());
        s.show();
    }

    private void away() {
        finish();
        BlockAccessibilityService.backSoon();
    }

    @Override
    public void onBackPressed() {
        away();
    }
}
