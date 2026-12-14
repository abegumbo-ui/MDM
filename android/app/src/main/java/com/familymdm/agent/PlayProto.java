package com.familymdm.agent;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A very small protocol-buffers writer and reader, just enough for the handful of Google Play
 * messages {@link PlayAnon} sends and reads. Written for LockGuard; no outside library.
 */
final class PlayProto {
    private PlayProto() {}

    /** Builds one message. Every call writes the field, even a zero or empty value. */
    static final class Out {
        private final ByteArrayOutputStream buf = new ByteArrayOutputStream();

        Out varint(int field, long value) {
            tag(field, 0);
            rawVarint(value);
            return this;
        }

        Out bool(int field, boolean value) {
            return varint(field, value ? 1 : 0);
        }

        Out fixed64(int field, long value) {
            tag(field, 1);
            for (int i = 0; i < 8; i++) buf.write((int) (value >>> (8 * i)) & 0xFF);
            return this;
        }

        Out string(int field, String value) {
            return bytes(field, (value == null ? "" : value).getBytes(StandardCharsets.UTF_8));
        }

        Out strings(int field, List<String> values) {
            for (String v : values) string(field, v);
            return this;
        }

        Out bytes(int field, byte[] value) {
            tag(field, 2);
            rawVarint(value.length);
            buf.write(value, 0, value.length);
            return this;
        }

        Out message(int field, Out value) {
            return bytes(field, value.toBytes());
        }

        byte[] toBytes() {
            return buf.toByteArray();
        }

        private void tag(int field, int wireType) {
            rawVarint(((long) field << 3) | wireType);
        }

        private void rawVarint(long v) {
            while ((v & ~0x7FL) != 0) {
                buf.write((int) ((v & 0x7F) | 0x80));
                v >>>= 7;
            }
            buf.write((int) v);
        }
    }

    /** One parsed message: every field number with its values in order (numbers as Long, the rest as byte[]). */
    static final class In {
        private final Map<Integer, List<Object>> fields = new LinkedHashMap<>();

        static In parse(byte[] data) {
            In in = new In();
            if (data == null) return in;
            int[] pos = {0};
            while (pos[0] < data.length) {
                long tag = readVarint(data, pos);
                int field = (int) (tag >>> 3);
                int type = (int) (tag & 7);
                Object value;
                switch (type) {
                    case 0:
                        value = readVarint(data, pos);
                        break;
                    case 1:
                        value = readFixed(data, pos, 8);
                        break;
                    case 2: {
                        int len = (int) readVarint(data, pos);
                        if (len < 0 || pos[0] + len > data.length) throw new IllegalArgumentException("bad length");
                        byte[] b = new byte[len];
                        System.arraycopy(data, pos[0], b, 0, len);
                        pos[0] += len;
                        value = b;
                        break;
                    }
                    case 5:
                        value = readFixed(data, pos, 4);
                        break;
                    default:
                        throw new IllegalArgumentException("unsupported wire type " + type);
                }
                List<Object> list = in.fields.get(field);
                if (list == null) {
                    list = new ArrayList<>();
                    in.fields.put(field, list);
                }
                list.add(value);
            }
            return in;
        }

        boolean has(int field) {
            return fields.containsKey(field);
        }

        long number(int field) {
            List<Object> l = fields.get(field);
            if (l == null) return 0;
            Object o = l.get(0);
            return o instanceof Long ? (Long) o : 0;
        }

        byte[] bytes(int field) {
            List<Object> l = fields.get(field);
            if (l == null) return new byte[0];
            Object o = l.get(0);
            return o instanceof byte[] ? (byte[]) o : new byte[0];
        }

        String string(int field) {
            return new String(bytes(field), StandardCharsets.UTF_8);
        }

        In message(int field) {
            return parse(bytes(field));
        }

        List<In> messages(int field) {
            List<Object> l = fields.get(field);
            if (l == null) return Collections.emptyList();
            List<In> out = new ArrayList<>();
            for (Object o : l) if (o instanceof byte[]) out.add(parse((byte[]) o));
            return out;
        }

        /** Follows a path of nested messages, e.g. path(2, 3, 2) = field 2 → its field 3 → its field 2. */
        In path(int... fieldsPath) {
            In cur = this;
            for (int f : fieldsPath) cur = cur.message(f);
            return cur;
        }

        private static long readVarint(byte[] d, int[] pos) {
            long result = 0;
            int shift = 0;
            while (true) {
                if (pos[0] >= d.length) throw new IllegalArgumentException("truncated");
                int b = d[pos[0]++] & 0xFF;
                result |= (long) (b & 0x7F) << shift;
                if ((b & 0x80) == 0) return result;
                shift += 7;
                if (shift > 63) throw new IllegalArgumentException("varint too long");
            }
        }

        private static long readFixed(byte[] d, int[] pos, int n) {
            if (pos[0] + n > d.length) throw new IllegalArgumentException("truncated");
            long v = 0;
            for (int i = 0; i < n; i++) v |= (long) (d[pos[0] + i] & 0xFF) << (8 * i);
            pos[0] += n;
            return v;
        }
    }
}
