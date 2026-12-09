import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { colors } from "../theme/colors";
import { fonts, size } from "../theme/typography";
import { useAuth } from "../context/AuthContext";
import {
  deleteHoarding,
  saveHoarding,
  uploadPhoto,
  HoardingInput,
  VendorHoarding,
} from "../api/client";
import { HOARDING_LIGHTING, HOARDING_MEDIA_TYPES } from "../data/roles";import {
  fromIsoDate,
  parsePin,
  toIsoDate,
  HOARDING_STATUS,
} from "../lib/hoardings";
import Field from "../components/Field";
import Button from "../components/Button";
import Chip from "../components/Chip";
import ScreenHeader from "../components/ScreenHeader";
import type { RootStackParamList } from "../navigation/types";

/** Same cap as the console */
const MAX_PHOTOS = 8;

/** A saved listing in the shape the form sends, to spot what changed */
function inputOf(h: VendorHoarding): HoardingInput {
  return {
    title: h.title,
    mediaType: h.media_type,
    city: h.city,
    area: h.area,
    address: h.address,
    latitude: h.latitude,
    longitude: h.longitude,
    widthFt: h.width_ft,
    heightFt: h.height_ft,
    illumination: h.illumination,
    facing: h.facing,
    traffic: h.traffic,
    pricePerMonth: h.price_per_month,
    minMonths: h.min_months,
    availability: h.availability,
    availableFrom: h.availability === "booked" ? h.available_from : null,
    description: h.description,
    photos: h.photos,
  };
}

/** Decimal feet, e.g. "40" or "12.5" */
const cleanDecimal = (t: string) =>
  t.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
const cleanInt = (t: string) => t.replace(/[^0-9]/g, "");

/**
 * A vendor adding or editing one of their hoarding sites. The fields
 * mirror the console's hoarding form, so what the team approves is
 * exactly what Lasan Mart shows. Visibility and order stay with the team.
 */
export default function HoardingFormScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, "HoardingForm">>();
  const { profile } = useAuth();
  const h = params?.hoarding;

  const [photos, setPhotos] = useState<string[]>(h?.photos ?? []);
  const [title, setTitle] = useState(h?.title ?? "");
  const [mediaType, setMediaType] = useState(h?.media_type ?? "Billboard");
  const [lighting, setLighting] = useState(h?.illumination ?? "");
  const [city, setCity] = useState(h?.city ?? profile?.city ?? "");
  const [area, setArea] = useState(h?.area ?? "");
  const [address, setAddress] = useState(h?.address ?? "");
  const [pin, setPin] = useState(
    h?.latitude != null && h?.longitude != null
      ? `${h.latitude}, ${h.longitude}`
      : "",
  );
  const [widthFt, setWidthFt] = useState(h?.width_ft?.toString() ?? "");
  const [heightFt, setHeightFt] = useState(h?.height_ft?.toString() ?? "");
  const [price, setPrice] = useState(h?.price_per_month?.toString() ?? "");
  const [minMonths, setMinMonths] = useState(h?.min_months?.toString() ?? "");
  const [facing, setFacing] = useState(h?.facing ?? "");
  const [traffic, setTraffic] = useState(h?.traffic ?? "");
  const [availability, setAvailability] = useState<"available" | "booked">(
    h?.availability ?? "available",
  );
  const [freeFrom, setFreeFrom] = useState(fromIsoDate(h?.available_from));
  const [description, setDescription] = useState(h?.description ?? "");

  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const busy = saving || uploading > 0;

  /* Enough for a customer to judge the site — the rest is a bonus */
  const ready =
    !busy &&
    photos.length > 0 &&
    title.trim().length > 1 &&
    city.trim().length > 1 &&
    area.trim().length > 1 &&
    Number(widthFt) > 0 &&
    Number(heightFt) > 0 &&
    Number(price) > 0;

  /** The system picker needs no permission — see ProfileScreen */
  const addPhotos = async () => {
    const room = MAX_PHOTOS - photos.length;
    if (busy || room <= 0) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: room,
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.length) return;

    const picked = result.assets.slice(0, room);

    setUploading(picked.length);

    try {
      // One at a time, so they keep the order they were picked in
      for (const a of picked) {
        const url = await uploadPhoto(a.uri, "hoarding");
        setPhotos((prev) => [...prev, url]);
        setUploading((n) => n - 1);
      }
    } catch (err: any) {
      Alert.alert("Upload failed", err?.message || "Please try again.");
    } finally {
      setUploading(0);
    }
  };

  const photoOptions = (url: string, i: number) => {
    Alert.alert("Photo", undefined, [
      ...(i > 0
        ? [
            {
              text: "Make cover photo",
              onPress: () =>
                setPhotos((p) => [url, ...p.filter((x) => x !== url)]),
            },
          ]
        : []),
      {
        text: "Remove",
        style: "destructive" as const,
        onPress: () => setPhotos((p) => p.filter((x) => x !== url)),
      },
      { text: "Cancel", style: "cancel" as const },
    ]);
  };

  const save = async () => {
    if (!ready || inFlight.current) return;

    const parsed = parsePin(pin);
    if (parsed === false) {
      Alert.alert(
        "Check the map pin",
        "It should look like 17.4483, 78.3915 — two numbers with a comma.",
      );
      return;
    }

    const freeIso = availability === "booked" ? toIsoDate(freeFrom) : null;
    if (freeIso === false) {
      Alert.alert("Check the date", "Write it as DD-MM-YYYY, e.g. 01-03-2027.");
      return;
    }

    const input: HoardingInput = {
      title: title.trim(),
      mediaType,
      city: city.trim(),
      area: area.trim(),
      address: address.trim() || null,
      latitude: parsed ? parsed.lat : null,
      longitude: parsed ? parsed.lng : null,
      widthFt: Number(widthFt),
      heightFt: Number(heightFt),
      illumination: lighting || null,
      facing: facing.trim() || null,
      traffic: traffic.trim() || null,
      pricePerMonth: Number(price),
      minMonths: minMonths ? Number(minMonths) : null,
      availability,
      availableFrom: freeIso,
      description: description.trim() || null,
      photos,
    };

    // What changed decides whether it needs the team again
    const changed = h
      ? (Object.keys(input) as (keyof HoardingInput)[]).filter(
          (k) => JSON.stringify(input[k]) !== JSON.stringify(inputOf(h)[k]),
        )
      : [];
    if (h && changed.length === 0) {
      navigation.goBack();
      return;
    }
    const availabilityOnly =
      !!h &&
      changed.every((k) => k === "availability" || k === "availableFrom");

    inFlight.current = true;
    setSaving(true);
    try {
      if (availabilityOnly) {
        // Booked/available stays live — no review needed
        await saveHoarding(
          { availability: input.availability, availableFrom: input.availableFrom },
          h!.id,
        );
        navigation.goBack();
        return;
      }

      await saveHoarding(input, h?.id);
      Alert.alert(
        h ? "Sent for review" : "Hoarding submitted",
        "Our team will check the details and photos. It shows up on Lasan Mart once it's approved.",
        [{ text: "OK", onPress: () => navigation.goBack() }],
      );
    } catch (err: any) {
      Alert.alert("Could not save", err?.message || "Please try again.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const remove = () => {
    if (!h || busy) return;
    Alert.alert(
      "Remove this hoarding?",
      "It comes off Lasan Mart and your list. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            setSaving(true);
            try {
              await deleteHoarding(h.id);
              navigation.goBack();
            } catch (err: any) {
              Alert.alert("Could not remove", err?.message || "Please try again.");
              setSaving(false);
            }
          },
        },
      ],
    );
  };

  const status = h ? HOARDING_STATUS[h.status] : null;

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScreenHeader
          title={h ? "Edit hoarding" : "Add a hoarding"}
          onBack={() => !busy && navigation.goBack()}
        />

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 40 + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Where it stands, and what the team said */}
          {h && status && (
            <View style={styles.statusBox}>
              <View style={styles.statusRow}>
                <View style={[styles.dot, { backgroundColor: status.color }]} />
                <Text style={[styles.statusLabel, { color: status.text }]}>
                  {status.label}
                </Text>
              </View>
              {h.status === "rejected" && !!h.review_note && (
                <Text style={styles.statusNote}>{h.review_note}</Text>
              )}
              <Text style={styles.statusHint}>
                Changing the details sends it back to our team for review.
                Marking it booked or available doesn't.
              </Text>
            </View>
          )}

          {/* ---------- Photos ---------- */}
          <Text style={styles.groupLabel}>
            Photos *{"  "}
            <Text style={styles.groupHint}>The first one is the cover</Text>
          </Text>
          <View style={styles.photoGrid}>
            {photos.map((url, i) => (
              <TouchableOpacity
                key={url}
                style={styles.photoCell}
                activeOpacity={0.85}
                onPress={() => photoOptions(url, i)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={i === 0 ? "Cover photo" : `Photo ${i + 1}`}
              >
                <Image
                  source={{ uri: url }}
                  style={styles.photo}
                  accessibilityIgnoresInvertColors
                />
                {i === 0 && (
                  <View style={styles.coverTag}>
                    <Text style={styles.coverText}>Cover</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}

            {photos.length < MAX_PHOTOS && (
              <TouchableOpacity
                style={[styles.photoCell, styles.addCell]}
                activeOpacity={0.85}
                onPress={addPhotos}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Add photos"
              >
                {uploading > 0 ? (
                  <>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={styles.addText}>Uploading {uploading}…</Text>
                  </>
                ) : (
                  <>
                    <MaterialCommunityIcons
                      name="image-plus"
                      size={24}
                      color={colors.textLight}
                    />
                    <Text style={styles.addText}>Add photos</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.hint}>
            Daytime shots, straight on and from the road. Up to {MAX_PHOTOS}.
          </Text>

          {/* ---------- What it is ---------- */}
          <Field
            label="Title *"
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Hitech City Flyover, facing Cyber Towers"
            maxLength={120}
          />

          <Text style={styles.groupLabel}>Type *</Text>
          <View style={styles.chipWrap}>
            {HOARDING_MEDIA_TYPES.map((t) => (
              <Chip
                key={t}
                label={t}
                active={mediaType === t}
                onPress={() => setMediaType(t)}
              />
            ))}
          </View>

          <Text style={[styles.groupLabel, styles.gapTop]}>Lighting</Text>
          <View style={styles.chipWrap}>
            {HOARDING_LIGHTING.map((t) => (
              <Chip
                key={t}
                label={t}
                active={lighting === t}
                onPress={() => setLighting(lighting === t ? "" : t)}
              />
            ))}
          </View>

          {/* ---------- Where ---------- */}
          <Text style={styles.section}>LOCATION</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="City *"
                value={city}
                onChangeText={setCity}
                placeholder="Hyderabad"
                autoCapitalize="words"
                maxLength={60}
              />
            </View>
            <View style={{ width: 12 }} />
            <View style={{ flex: 1 }}>
              <Field
                label="Area *"
                value={area}
                onChangeText={setArea}
                placeholder="Madhapur"
                autoCapitalize="words"
                maxLength={80}
              />
            </View>
          </View>

          <Field
            label="Address / landmark"
            value={address}
            onChangeText={setAddress}
            placeholder="Opp. Inorbit Mall, Mindspace Road"
            maxLength={200}
          />

          <Field
            label="Map pin"
            value={pin}
            onChangeText={setPin}
            placeholder="17.4483, 78.3915"
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
            hint="In Google Maps, press and hold the spot, then copy the numbers shown at the top"
          />

          {/* ---------- Size and price ---------- */}
          <Text style={styles.section}>SIZE AND PRICE</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Width (ft) *"
                value={widthFt}
                onChangeText={(t) => setWidthFt(cleanDecimal(t))}
                placeholder="40"
                keyboardType="decimal-pad"
                maxLength={6}
              />
            </View>
            <View style={{ width: 12 }} />
            <View style={{ flex: 1 }}>
              <Field
                label="Height (ft) *"
                value={heightFt}
                onChangeText={(t) => setHeightFt(cleanDecimal(t))}
                placeholder="20"
                keyboardType="decimal-pad"
                maxLength={6}
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 3 }}>
              <Field
                label="Price per month *"
                prefix="₹"
                value={price}
                onChangeText={(t) => setPrice(cleanInt(t))}
                placeholder="85000"
                keyboardType="number-pad"
                maxLength={9}
              />
            </View>
            <View style={{ width: 12 }} />
            <View style={{ flex: 2 }}>
              <Field
                label="Min. months"
                value={minMonths}
                onChangeText={(t) => setMinMonths(cleanInt(t))}
                placeholder="1"
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
          </View>

          <Field
            label="Facing"
            value={facing}
            onChangeText={setFacing}
            placeholder="Traffic towards Gachibowli"
            maxLength={120}
          />
          <Field
            label="Traffic / footfall"
            value={traffic}
            onChangeText={setTraffic}
            placeholder="~1.2 lakh vehicles a day"
            maxLength={120}
          />

          {/* ---------- Availability ---------- */}
          <Text style={styles.section}>AVAILABILITY</Text>
          <View style={styles.chipWrap}>
            <Chip
              label="Available now"
              icon="check-circle-outline"
              active={availability === "available"}
              onPress={() => setAvailability("available")}
            />
            <Chip
              label="Booked"
              icon="clock-outline"
              active={availability === "booked"}
              onPress={() => setAvailability("booked")}
            />
          </View>

          {availability === "booked" && (
            <View style={styles.gapTop}>
              <Field
                label="Free again from"
                value={freeFrom}
                onChangeText={setFreeFrom}
                placeholder="DD-MM-YYYY"
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />
            </View>
          )}

          <View style={styles.gapTop}>
            <Field
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Anything else a customer should know — visibility, nearby landmarks, printing and mounting included or not…"
              multiline
              maxLength={1000}
            />
          </View>

          <Button
            label={h ? "Save and send for review" : "Submit for review"}
            onPress={save}
            disabled={!ready}
            busy={saving}
            style={{ marginTop: 8 }}
          />

          {!ready && !busy && (
            <Text style={styles.note}>
              Add at least one photo, the title, city, area, size and price
            </Text>
          )}

          {h && (
            <Button
              label="Remove this hoarding"
              variant="ghost"
              onPress={remove}
              disabled={busy}
              style={{ marginTop: 6 }}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20 },

  statusBox: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 22,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusLabel: { fontFamily: fonts.semibold, fontSize: size.md },
  statusNote: {
    fontFamily: fonts.medium,
    fontSize: size.sm,
    lineHeight: 18,
    color: colors.textDark,
    marginTop: 8,
  },
  statusHint: {
    fontFamily: fonts.regular,
    fontSize: size.xs,
    color: colors.textLight,
    marginTop: 6,
  },

  groupLabel: {
    fontFamily: fonts.medium,
    fontSize: size.sm,
    color: colors.textMid,
    marginBottom: 10,
  },
  groupHint: {
    fontFamily: fonts.regular,
    fontSize: size.xs,
    color: colors.textLight,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: size.xs,
    color: colors.textLight,
    marginTop: 8,
    marginBottom: 20,
  },

  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photoCell: {
    width: "31.5%",
    aspectRatio: 4 / 3,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  photo: { width: "100%", height: "100%" },
  coverTag: {
    position: "absolute",
    top: 6,
    left: 6,
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  coverText: {
    fontFamily: fonts.semibold,
    fontSize: size.xxs,
    color: colors.white,
  },
  addCell: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  addText: {
    fontFamily: fonts.medium,
    fontSize: size.xxs,
    color: colors.textLight,
  },

  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gapTop: { marginTop: 18 },

  section: {
    fontFamily: fonts.semibold,
    fontSize: size.xxs,
    color: colors.textLight,
    letterSpacing: 0.9,
    marginTop: 28,
    marginBottom: 14,
  },
  row: { flexDirection: "row" },

  note: {
    fontFamily: fonts.regular,
    fontSize: size.xs,
    color: colors.textLight,
    textAlign: "center",
    marginTop: 12,
  },
});
