package com.familymdm.agent.sitepolicy;

import org.junit.Test;
import static org.junit.Assert.*;

public class GboardBlockCheck {
    @Test public void searchMarker() {
        assertTrue(GboardBlock.isSearchMarker("com.google.android.inputmethod.latin:id/key_pos_back_to_prime"));
        assertTrue(GboardBlock.isSearchMarker("com.google.android.inputmethod.latin:id/key_pos_search_header_search"));
        assertFalse(GboardBlock.isSearchMarker("com.google.android.inputmethod.latin:id/key_pos_a"));
        assertFalse(GboardBlock.isSearchMarker(null));
    }

    @Test public void mediaPanel() {
        assertTrue(GboardBlock.isMediaPanel("com.google.android.inputmethod.latin.GifPickerActivity"));
        assertTrue(GboardBlock.isMediaPanel("StickerSearchView"));
        assertTrue(GboardBlock.isMediaPanel("EmojiPalettesView"));
        assertFalse(GboardBlock.isMediaPanel("KeyboardView"));
        assertFalse(GboardBlock.isMediaPanel(null));
    }

    @Test public void isGboard() {
        assertTrue(GboardBlock.isGboard("com.google.android.inputmethod.latin"));
        assertTrue(GboardBlock.isGboard("com.google.android.inputmethod.latin.canary"));
        assertFalse(GboardBlock.isGboard("com.samsung.android.honeyboard"));
    }
}
