#[cfg(test)]
mod tests {
    use crate::commands::export::*;

    #[test]
    fn volume_automation_expression_contains_rebased_linear_and_exponential_segments() {
        let expression = build_automation_volume_expression(&[
            ExportAudioKeyframe {
                time: 0.0,
                gain: 0.5,
                easing: Some("linear".to_string()),
            },
            ExportAudioKeyframe {
                time: 1.0,
                gain: 1.0,
                easing: Some("linear".to_string()),
            },
            ExportAudioKeyframe {
                time: 2.0,
                gain: 0.25,
                easing: Some("exponential".to_string()),
            },
        ])
        .expect("automation expression");

        assert!(expression.contains("if(lt(t\\,2.000000)"));
        assert!(expression.contains("pow("));
        assert!(expression.contains("0.500000"));
    }

    #[test]
    fn test_cly_bug_003_export_audio_amix_normalize_zero() {
        let clips = vec![
            ExportAudioClip {
                reverse: false,
                freeze: false,
                speed_keyframes: None,
                path: "/path/to/voice.mp3".to_string(),
                start_time: 0.0,
                duration: 5.0,
                volume: 1.0,
                trim_in: 0.0,
                speed: None,
                preserve_pitch: None,
                fade_in: None,
                fade_out: None,
                fade_in_curve: None,
                fade_out_curve: None,
                eq_low: None,
                eq_mid: None,
                eq_high: None,
                pan: None,
                noise_suppression: None,
                volume_keyframes: None,
                channel_map: None,
                channel_mode: None,
                downmix: None,
            },
            ExportAudioClip {
                reverse: false,
                freeze: false,
                speed_keyframes: None,
                path: "/path/to/music.mp3".to_string(),
                start_time: 1.0,
                duration: 4.0,
                volume: 0.8,
                trim_in: 0.0,
                speed: None,
                preserve_pitch: None,
                fade_in: None,
                fade_out: None,
                fade_in_curve: None,
                fade_out_curve: None,
                eq_low: None,
                eq_mid: None,
                eq_high: None,
                pan: None,
                noise_suppression: None,
                volume_keyframes: None,
                channel_map: None,
                channel_mode: None,
                downmix: None,
            },
        ];

        let filter_complex = build_export_audio_filter_complex(&clips, 5.0);

        // CLY-BUG-003: amix must specify normalize=0 to avoid automatic attenuation
        assert!(
            filter_complex.contains("amix=inputs=3:duration=longest:normalize=0[a]"),
            "Expected amix filter to specify normalize=0, but got: {}",
            filter_complex
        );
        assert!(
            !filter_complex.contains(":normalize=1"),
            "amix must never normalize=1 in Clypra export"
        );
    }

    #[test]
    fn test_export_audio_speed_filter_chain() {
        assert_eq!(
            build_atempo_filter_chain(2.0),
            "atempo=2.0000"
        );
        assert_eq!(
            build_atempo_filter_chain(4.0),
            "atempo=2.0,atempo=2.0000"
        );
        assert_eq!(
            build_atempo_filter_chain(0.25),
            "atempo=0.5,atempo=0.5000"
        );

        let clip_2x = ExportAudioClip {
            reverse: false,
            freeze: false,
            speed_keyframes: None,
            path: "/path/to/voice.mp3".to_string(),
            start_time: 1.0,
            duration: 5.0,
            trim_in: 0.0,
            speed: Some(2.0),
            preserve_pitch: Some(true),
            volume: 1.0,
            fade_in: None,
            fade_out: None,
            fade_in_curve: None,
            fade_out_curve: None,
            eq_low: None,
            eq_mid: None,
            eq_high: None,
            pan: None,
            noise_suppression: None,
            volume_keyframes: None,
            channel_map: None,
            channel_mode: None,
            downmix: None,
        };

        let filter = build_export_audio_filter_complex(&[clip_2x.clone()], 10.0);
        // atrim must cover 5.0 * 2.0 = 10.0 seconds of source audio
        assert!(filter.contains("atrim=start=0.000:end=10.000"));
        // atempo filter must be included
        assert!(filter.contains("atempo=2.0000"));

        let mut reverse_clip = clip_2x.clone();
        reverse_clip.reverse = true;
        let reverse_filter = build_export_audio_filter_complex(&[reverse_clip], 10.0);
        assert!(reverse_filter.contains(",areverse"));

        let mut ramp_clip = clip_2x.clone();
        ramp_clip.duration = 2.0;
        ramp_clip.speed = None;
        ramp_clip.speed_keyframes = Some(vec![
            ExportSpeedKeyframe {
                time: 0.0,
                speed: 0.5,
                easing: None,
            },
            ExportSpeedKeyframe {
                time: 2.0,
                speed: 2.0,
                easing: None,
            },
        ]);
        let ramp_filter = build_export_audio_filter_complex(&[ramp_clip], 2.0);
        assert!(ramp_filter.contains("asplit="));
        assert!(ramp_filter.contains("concat=n="));
        assert!(ramp_filter.matches("atempo=").count() > 1);

        let mut freeze_clip = clip_2x;
        freeze_clip.freeze = true;
        freeze_clip.duration = 2.0;
        freeze_clip.speed = Some(0.0);
        let freeze_filter = build_export_audio_filter_complex(&[freeze_clip], 2.0);
        assert!(freeze_filter.contains("anullsrc=channel_layout=stereo:sample_rate=48000:duration=2.000000"));
        assert!(!freeze_filter.contains("[1:a]aresample"));
        assert!(!freeze_filter.contains("[1:a]atrim"));
    }

    #[test]
    fn test_export_audio_speed_ramp_runs_through_ffmpeg() {
        let ffmpeg = std::env::var("FFMPEG").unwrap_or_else(|_| "ffmpeg".to_string());
        let ffprobe = std::env::var("FFPROBE").unwrap_or_else(|_| "ffprobe".to_string());
        let temp = std::env::temp_dir();
        let output = temp.join("clypra-speed-ramp-audio-test.mp4");
        let _ = std::fs::remove_file(&output);

        let clip = ExportAudioClip {
            reverse: false,
            freeze: false,
            speed_keyframes: Some(vec![
                ExportSpeedKeyframe { time: 0.0, speed: 0.5, easing: None },
                ExportSpeedKeyframe { time: 2.0, speed: 2.0, easing: None },
            ]),
            path: "synthetic-sine".to_string(),
            start_time: 0.0,
            duration: 2.0,
            trim_in: 0.0,
            speed: None,
            preserve_pitch: Some(true),
            volume: 1.0,
            fade_in: None,
            fade_out: None,
            fade_in_curve: None,
            fade_out_curve: None,
            eq_low: None,
            eq_mid: None,
            eq_high: None,
            pan: None,
            noise_suppression: None,
            volume_keyframes: None,
            channel_map: None,
            channel_mode: None,
            downmix: None,
        };
        let filter = build_export_audio_filter_complex(std::slice::from_ref(&clip), 2.0);
        let output_path = output.to_string_lossy().to_string();
        let ffmpeg_result = std::process::Command::new(&ffmpeg)
            .args([
                "-y", "-loglevel", "error",
                "-f", "lavfi", "-i", "color=black:s=64x64:r=30:d=2",
                "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=4",
                "-filter_complex", &filter,
                "-map", "[v]", "-map", "[a]", "-t", "2",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                &output_path,
            ])
            .status()
            .expect("ffmpeg must be available for the synthetic export test");
        assert!(ffmpeg_result.success(), "ffmpeg speed-ramp export failed");

        let probe = std::process::Command::new(&ffprobe)
            .args([
                "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", &output_path,
            ])
            .output()
            .expect("ffprobe must be available for the synthetic export test");
        assert!(probe.status.success(), "ffprobe speed-ramp export failed");
        let duration: f64 = String::from_utf8_lossy(&probe.stdout)
            .trim()
            .parse()
            .expect("ffprobe duration should be numeric");
        assert!((duration - 2.0).abs() < 0.15, "unexpected export duration: {duration}");
        let _ = std::fs::remove_file(output);
    }

    #[test]
    fn test_export_freeze_audio_is_silent_with_synthetic_input() {
        let ffmpeg = std::env::var("FFMPEG").unwrap_or_else(|_| "ffmpeg".to_string());
        let ffprobe = std::env::var("FFPROBE").unwrap_or_else(|_| "ffprobe".to_string());
        let output = std::env::temp_dir().join(format!(
            "clypra-freeze-audio-test-{}.mp4",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&output);

        let clip = ExportAudioClip {
            reverse: false,
            freeze: true,
            speed_keyframes: None,
            path: "synthetic-sine".to_string(),
            start_time: 0.0,
            duration: 2.0,
            trim_in: 0.0,
            speed: Some(0.0),
            preserve_pitch: Some(true),
            volume: 1.0,
            fade_in: None,
            fade_out: None,
            fade_in_curve: None,
            fade_out_curve: None,
            eq_low: None,
            eq_mid: None,
            eq_high: None,
            pan: None,
            noise_suppression: None,
            volume_keyframes: None,
            channel_map: None,
            channel_mode: None,
            downmix: None,
        };
        let filter = build_export_audio_filter_complex(std::slice::from_ref(&clip), 2.0);
        let output_path = output.to_string_lossy().to_string();
        let ffmpeg_result = std::process::Command::new(&ffmpeg)
            .args([
                "-y", "-loglevel", "error",
                "-f", "lavfi", "-i", "color=black:s=64x64:r=30:d=2",
                "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=4",
                "-filter_complex", &filter,
                "-map", "[v]", "-map", "[a]", "-t", "2",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                &output_path,
            ])
            .status()
            .expect("ffmpeg must be available for the synthetic freeze export test");
        assert!(ffmpeg_result.success(), "ffmpeg freeze export failed");

        let probe = std::process::Command::new(&ffprobe)
            .args([
                "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", &output_path,
            ])
            .output()
            .expect("ffprobe must be available for the synthetic freeze export test");
        assert!(probe.status.success(), "ffprobe freeze export failed");
        let duration: f64 = String::from_utf8_lossy(&probe.stdout)
            .trim()
            .parse()
            .expect("ffprobe freeze duration should be numeric");
        assert!((duration - 2.0).abs() < 0.15, "unexpected freeze export duration: {duration}");

        let volume = std::process::Command::new(&ffmpeg)
            .args(["-i", &output_path, "-af", "volumedetect", "-f", "null", "-"])
            .output()
            .expect("ffmpeg must be available for the synthetic freeze volume check");
        assert!(volume.status.success(), "ffmpeg freeze volume check failed");
        let diagnostics = String::from_utf8_lossy(&volume.stderr);
        let mean_volume = diagnostics
            .lines()
            .find_map(|line| line.split_once("mean_volume: ").map(|(_, value)| value))
            .and_then(|value| value.strip_suffix(" dB"))
            .and_then(|value| value.parse::<f64>().ok())
            .expect("volumedetect should report mean volume");
        assert!(mean_volume <= -90.0,
            "freeze audio should be silent, got mean volume {mean_volume} dB");
        let _ = std::fs::remove_file(output);
    }

    fn base_test_config() -> ExportConfig {
        ExportConfig {
            output_path: "/tmp/test_export.mp4".to_string(),
            width: 1920,
            height: 1080,
            frame_rate: 30.0,
            total_frames: 90,
            codec: "h264".to_string(),
            preset: "medium".to_string(),
            crf: 23,
            pixel_format: "yuv420p".to_string(),
            audio_clips: None,
        }
    }

    #[tokio::test]
    async fn export_session_preserves_synthetic_frame_order() {
        let output = std::env::temp_dir().join(format!("clypra-session-{}.mp4", uuid::Uuid::new_v4()));
        let mut config = base_test_config();
        config.output_path = output.to_string_lossy().into_owned();
        config.width = 64;
        config.height = 64;
        config.total_frames = 30;

        let session = start_video_export(config, tauri::ipc::Channel::new(|_| Ok(())))
            .await
            .expect("start desktop export");

        let write_result = async {
            for color in [[255, 0, 0, 255], [0, 0, 255, 255]] {
                let frame = color.repeat(64 * 64);
                for _ in 0..15 {
                    write_export_frame_bytes(&session, &frame).await?;
                }
            }
            Ok::<(), String>(())
        }
        .await;
        if let Err(error) = write_result {
            let _ = cancel_video_export(session).await;
            panic!("write synthetic frames: {error}");
        }
        let timings = finalize_video_export(session).await.expect("finalize desktop export");
        assert_eq!(timings.frames_written, 30);

        let decoded = crate::commands::binary_resolver::create_async_command("ffmpeg")
            .args(["-v", "error", "-i"])
            .arg(&output)
            .args(["-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"])
            .output()
            .await;
        let _ = std::fs::remove_file(&output);
        let decoded = decoded.expect("decode desktop export");
        assert!(decoded.status.success(), "{}", String::from_utf8_lossy(&decoded.stderr));
        assert_eq!(decoded.stdout.len(), 30 * 3);
        for (index, pixel) in decoded.stdout.chunks_exact(3).enumerate() {
            let (dominant, other) = if index < 15 { (0, 2) } else { (2, 0) };
            assert!(pixel[dominant] > 200 && pixel[other] < 40, "frame {index}: {pixel:?}");
        }
    }

    #[test]
    fn test_validate_compositor_export_config_valid() {
        let config = base_test_config();
        assert!(validate_compositor_export_config(&config).is_ok());
    }

    #[test]
    fn test_validate_compositor_export_config_invalid_dimensions() {
        let mut config = base_test_config();
        config.width = 0;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid export dimensions"));

        config.width = 1920;
        config.height = 0;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid export dimensions"));

        config.width = 8000;
        config.height = 1080;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Export dimensions too large"));
    }

    #[test]
    fn test_validate_compositor_export_config_invalid_frame_rate() {
        let mut config = base_test_config();
        config.frame_rate = 0.0;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid frame rate"));

        config.frame_rate = -24.0;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid frame rate"));

        config.frame_rate = f64::NAN;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid frame rate"));

        config.frame_rate = f64::INFINITY;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid frame rate"));

        config.frame_rate = 300.0;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid frame rate"));
    }

    #[test]
    fn test_validate_compositor_export_config_zero_frames() {
        let mut config = base_test_config();
        config.total_frames = 0;
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("total_frames must be greater than 0"));
    }

    #[test]
    fn test_validate_compositor_export_config_empty_output_path() {
        let mut config = base_test_config();
        config.output_path = "   ".to_string();
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("output_path cannot be empty"));
    }

    #[test]
    fn test_validate_compositor_export_config_audio_bounds() {
        let mut config = base_test_config();
        config.audio_clips = Some(vec![ExportAudioClip {
            reverse: false,
            freeze: false,
            speed_keyframes: None,
            path: "/tmp/audio.mp3".to_string(),
            start_time: 0.0,
            duration: -1.0,
            trim_in: 0.0,
            speed: None,
            preserve_pitch: None,
            volume: 1.0,
            fade_in: None,
            fade_out: None,
            fade_in_curve: None,
            fade_out_curve: None,
            pan: None,
            eq_low: None,
            eq_mid: None,
            eq_high: None,
            noise_suppression: None,
            volume_keyframes: None,
            channel_mode: None,
            downmix: None,
            channel_map: None,
        }]);
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid audio clip duration"));

        let mut config = base_test_config();
        config.audio_clips = Some(vec![ExportAudioClip {
            reverse: false,
            freeze: false,
            speed_keyframes: None,
            path: "/tmp/audio.mp3".to_string(),
            start_time: -0.5,
            duration: 1.0,
            trim_in: 0.0,
            speed: None,
            preserve_pitch: None,
            volume: 1.0,
            fade_in: None,
            fade_out: None,
            fade_in_curve: None,
            fade_out_curve: None,
            pan: None,
            eq_low: None,
            eq_mid: None,
            eq_high: None,
            noise_suppression: None,
            volume_keyframes: None,
            channel_mode: None,
            downmix: None,
            channel_map: None,
        }]);
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid audio clip start_time"));

        let mut config = base_test_config();
        config.audio_clips = Some(vec![ExportAudioClip {
            reverse: false,
            freeze: false,
            speed_keyframes: None,
            path: "/tmp/audio.mp3".to_string(),
            start_time: 0.0,
            duration: 1.0,
            trim_in: 0.0,
            speed: None,
            preserve_pitch: None,
            volume: 1.0,
            fade_in: None,
            fade_out: None,
            fade_in_curve: None,
            fade_out_curve: None,
            pan: Some(2.5),
            eq_low: None,
            eq_mid: None,
            eq_high: None,
            noise_suppression: None,
            volume_keyframes: None,
            channel_mode: None,
            downmix: None,
            channel_map: None,
        }]);
        assert!(validate_compositor_export_config(&config)
            .unwrap_err()
            .contains("Invalid audio clip pan"));
    }

    #[tokio::test]
    async fn test_atomic_or_copy_commit_success() {
        let dir = std::env::temp_dir().join(format!("clypra-test-commit-{}", uuid::Uuid::new_v4()));
        tokio::fs::create_dir_all(&dir).await.unwrap();

        let src = dir.join("test_src.tmp");
        let dst = dir.join("subdir").join("test_dst.mp4");

        tokio::fs::write(&src, b"video_data_123").await.unwrap();
        assert!(src.exists());

        let res = atomic_or_copy_commit(&src, &dst).await;
        assert!(res.is_ok(), "Commit failed: {:?}", res);
        assert!(!src.exists(), "Source should have been renamed or removed");
        assert!(dst.exists(), "Destination should exist");
        let data = tokio::fs::read(&dst).await.unwrap();
        assert_eq!(data, b"video_data_123");

        let _ = tokio::fs::remove_dir_all(&dir).await;
    }

    #[test]
    fn test_smoke_test_normalized_t_underflow_guard() {
        let total_frames = 1u32;
        let t = if total_frames > 1 {
            0.0 / (total_frames - 1) as f64
        } else {
            0.0
        };
        assert_eq!(t, 0.0);

        let total_frames = 0u32;
        let t = if total_frames > 1 {
            0.0 / (total_frames - 1) as f64
        } else {
            0.0
        };
        assert_eq!(t, 0.0);

        let total_frames = 5u32;
        let t0 = 0.0 / (total_frames - 1) as f64;
        let t_last = 4.0 / (total_frames - 1) as f64;
        assert_eq!(t0, 0.0);
        assert_eq!(t_last, 1.0);
    }

    /// GPU rendering tests — require a real hardware adapter.
    /// Run locally with: cargo test -- --ignored
    #[tokio::test]
    #[ignore = "requires GPU hardware — run with cargo test -- --ignored"]
    async fn test_run_wgpu_smoke_test() {
        let test_output = std::env::temp_dir().join("wgpu_smoke_test.mp4");
        let path_str = test_output.to_string_lossy().to_string();

        let result = run_wgpu_smoke_test(path_str.clone()).await;
        assert!(result.is_ok(), "wgpu smoke test failed: {:?}", result.err());

        let metadata = std::fs::metadata(&test_output);
        assert!(metadata.is_ok(), "Exported MP4 file does not exist");
        assert!(metadata.unwrap().len() > 0, "Exported MP4 file is 0 bytes");

        println!(
            "Successfully generated native single-rectangle MP4 at: {}",
            path_str
        );
    }

    #[tokio::test]
    #[ignore = "requires GPU hardware — run with cargo test -- --ignored"]
    async fn test_native_document_wgpu_export() {
        let fixture_json = include_str!("../../fixtures/basic_rectangle_doc.json");
        let test_output = std::env::temp_dir().join("native_doc_wgpu_export.mp4");
        let path_str = test_output.to_string_lossy().to_string();

        let result =
            run_native_document_wgpu_export(fixture_json.to_string(), path_str.clone()).await;
        assert!(
            result.is_ok(),
            "Native OverlayDocument wgpu export failed: {:?}",
            result.err()
        );

        let metadata = std::fs::metadata(&test_output);
        assert!(
            metadata.is_ok(),
            "Exported MP4 file from OverlayDocument does not exist"
        );
        assert!(
            metadata.unwrap().len() > 0,
            "Exported MP4 file from OverlayDocument is 0 bytes"
        );

        println!(
            "Successfully rendered & exported OverlayDocument fixture to MP4: {}",
            path_str
        );
    }

    #[tokio::test]
    #[ignore = "requires GPU hardware — run with cargo test -- --ignored"]
    async fn test_revenue_data_story_wgpu_export() {
        let fixture_json = include_str!("../../fixtures/revenue_data_story_doc.json");
        let test_output = std::env::temp_dir().join("revenue_story_wgpu_export.mp4");
        let path_str = test_output.to_string_lossy().to_string();

        let result =
            run_native_document_wgpu_export(fixture_json.to_string(), path_str.clone()).await;
        assert!(
            result.is_ok(),
            "Native Revenue Data Story wgpu export failed: {:?}",
            result.err()
        );

        let metadata = std::fs::metadata(&test_output);
        assert!(
            metadata.is_ok(),
            "Exported Revenue Data Story MP4 file does not exist"
        );
        assert!(
            metadata.unwrap().len() > 0,
            "Exported Revenue Data Story MP4 file is 0 bytes"
        );

        println!("Successfully rendered & exported Revenue Data Story OverlayDocument fixture to MP4: {}", path_str);
    }

    #[tokio::test]
    #[ignore = "requires GPU hardware — run with cargo test -- --ignored"]
    async fn test_published_artifact_wgpu_export() {
        let artifact_json = include_str!("../../fixtures/published_revenue_story.json");
        let test_output = std::env::temp_dir().join("published_artifact_wgpu_export.mp4");
        let path_str = test_output.to_string_lossy().to_string();

        let result =
            run_native_document_wgpu_export(artifact_json.to_string(), path_str.clone()).await;
        assert!(
            result.is_ok(),
            "Published OverlayArtifact wgpu export failed: {:?}",
            result.err()
        );

        let metadata = std::fs::metadata(&test_output);
        assert!(
            metadata.is_ok(),
            "Exported Published OverlayArtifact MP4 file does not exist"
        );
        assert!(
            metadata.unwrap().len() > 0,
            "Exported Published OverlayArtifact MP4 file is 0 bytes"
        );

        println!(
            "Successfully extracted & rendered PublishedOverlayArtifact (rev 17) to MP4: {}",
            path_str
        );
    }
}
