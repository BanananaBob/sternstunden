package io.github.banananabob.sternstunden;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Gibt genau die Datei zum Lesen frei, die gerade geteilt wird (Ordner cache/teilen). */
public class TeilenProvider extends ContentProvider {
    private File datei(Uri u) {
        return new File(new File(getContext().getCacheDir(), "teilen"), new File(String.valueOf(u.getLastPathSegment())).getName());
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(datei(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[] {datei(u).getName(), datei(u).length()});
        return c;
    }

    @Override public String getType(Uri u) {
        String n = datei(u).getName();
        return n.endsWith(".png") ? "image/png" : n.endsWith(".json") ? "application/json" : "application/octet-stream";
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
