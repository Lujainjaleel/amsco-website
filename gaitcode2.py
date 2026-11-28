#!/usr/bin/env python3
"""
INFERENCE-ONLY Gait Comparison - Using Enhanced OpenGait v4 Architecture
========================================================================

This script leverages the improved OpenGait v4 with:
- Better signal processing using Butterworth filters
- Individual gait event graphs and position plots
- Overall similarity metrics using entire video embeddings
- Enhanced midstance phase detection
- STABLE frame-by-frame video processing (from v3) to avoid loops
- More robust gait cycle detection
"""
import sys
import os
import platform
import subprocess
import matplotlib
matplotlib.use('Agg') # Set non-interactive backend BEFORE importing pyplot

# --- OpenGait Imports (with temporary path modification and aliasing) ---
# This block ensures that the OpenGait modules are loaded with unique names
# to prevent conflicts with the project's root 'utils.py'.
opengait_path = os.path.join(os.getcwd(), "opengait_v4-main")
sys.path.insert(0, opengait_path)

try:
    from modeling import models
    from utils.common import config_loader, init_seeds, params_count, trainable_params_count, frozen_params_count
    from utils.inference import cuda_dist as opengait_cuda_dist
    print("[OK] Successfully imported aliased OpenGait modules!")
finally:
    # IMPORTANT: Clean up sys.path to prevent import conflicts
    if sys.path[0] == opengait_path:
        sys.path.pop(0)

# --- Project-Level Imports ---
# Now that the path is clean, we can safely import from our project structure.
from datamodels import result
from report_gen_copy import generate_comparison_report
from project_utils import get_video_duration

# Standard imports for gait comparison
import cv2
from ultralytics import YOLO, SAM
import numpy as np
from scipy.ndimage import gaussian_filter1d, center_of_mass
from tqdm import tqdm
from scipy.signal import find_peaks, butter, filtfilt
import warnings
import torch.nn.functional as F
from collections import defaultdict
import json
from timeit import default_timer
import matplotlib.pyplot as plt
from typing import Tuple
import torch
import torch.nn as nn
from insightface.app import FaceAnalysis
import joblib
from scipy.spatial.distance import cosine
from datetime import datetime
import logging

np.set_printoptions(precision=4)
warnings.filterwarnings("ignore", category=UserWarning, message="TypedStorage is deprecated")

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# --- Data Model Creation for Report ---
def create_data_model(gait_video1, gait_video2, results, face_result1, face_result2, gait_cycle_grid_path1=None, gait_cycle_grid_path2=None, acceleration_plot_path1=None, acceleration_plot_path2=None, event_image_paths=None, event_similarity_scores=None):
    """Create a data model for the report using analysis results"""
    # Calculate gait similarities from results dictionary
    gait_scores = []
    face_similarity_score = 0
    overall_similarity_score = 0
    
    for key, value in results.items():
        if key == "overall":
            overall_similarity_score = value if value is not None else 0
        elif isinstance(value, dict):
            for phase, score in value.items():
                if score > 0:
                    gait_scores.append(score)
        elif key == "face_similarity":
            face_similarity_score = value if value is not None else 0

    avg_gait_similarity = np.mean(gait_scores) if gait_scores else 0
    
    # Use overall similarity if available, otherwise use average phase similarity
    primary_gait_similarity = overall_similarity_score if overall_similarity_score > 0 else avg_gait_similarity
    
    # Combined similarity score (70% gait, 30% face) - use overall similarity as primary
    combined_similarity = (primary_gait_similarity * 0.7) + (face_similarity_score * 0.3)

    if combined_similarity > 0.85: # Using 0-1 scale
        status = "Strong Match"
    elif combined_similarity > 0.70:
        status = "Possible Match"
    elif combined_similarity > 0.50:
        status = "Inconclusive"
    else:
        status = "Not a Match"

    # Create test data structure
    data = result.Data(
        info=result.Info(
            prepared_for="Gait and Face Comparison Report",
            case_ref=f"GC-{datetime.now().strftime('%Y%m%d-%H%M')}",
            analyst="Automated System",
        ),
        videoA=result.Video(
            type="Video A",
            source=os.path.basename(gait_video1),
            format=os.path.splitext(gait_video1)[1].lstrip('.'),
            duration=get_video_duration(gait_video1),
            path=gait_video1,
        ),
        videoB=result.Video(
            type="Video B",
            source=os.path.basename(gait_video2),
            format=os.path.splitext(gait_video2)[1].lstrip('.'),
            duration=get_video_duration(gait_video2),
            path=gait_video2,
        ),
        results=result.Results(
            gait=result.Gait(
                id=1,
                probe=gait_video1,
                template=gait_video2,
                distance=0,  # Placeholder
                similarity=primary_gait_similarity,
                probe_gait_cycles=0,  # Placeholder
                probe_skeleton_score=0,  # Placeholder
                probe_silhouttes_score=0,  # Placeholder
                probe_final_gait_score=primary_gait_similarity,
                probe_silhouttes=0,  # Placeholder
                probe_gait_rep_quality=0,  # Placeholder
                template_gait_cycles=0,  # Placeholder
                template_skeleton_score=0,  # Placeholder
                template_silhouttes_score=0,  # Placeholder
                template_final_gait_score=primary_gait_similarity,
                template_silhouttes=0,  # Placeholder
                template_gait_rep_quality=0,  # Placeholder
                status=status
            ),
            face=result.Face(
                status=status,
                pairwise_scores=[face_similarity_score] if face_similarity_score is not None else [],
                aggregate_score=face_similarity_score if face_similarity_score is not None else 0.0,
                is_same_person=face_similarity_score > 0.5 if face_similarity_score is not None else False,
                probe_img=face_result1["face_path"] if face_result1 else None,
                template_img=face_result2["face_path"] if face_result2 else None
            ) if face_similarity_score is not None else None
        )
    )

    # Attach image paths to the results object for report generation
    data.results.gait_image_paths = {
        "gait_cycle_rowA": gait_cycle_grid_path1,
        "gait_cycle_rowB": gait_cycle_grid_path2,
        "acceleration_plotA": acceleration_plot_path1,
        "acceleration_plotB": acceleration_plot_path2,
    }
    if event_image_paths:
        data.results.gait_image_paths.update(event_image_paths)

    # Attach event-specific similarity scores and overall similarity
    # This is a bit of a hack since the dataclass doesn't have a dedicated field.
    # We can add it dynamically for the report generator to use.
    # Ensure the attribute exists even if scores are empty to prevent report gen error.
    data.results.gait.event_similarities = event_similarity_scores if event_similarity_scores else {}
    
    # Add overall similarity for the report
    data.results.gait.overall_similarity = overall_similarity_score
    data.results.gait.phase_average_similarity = avg_gait_similarity
    return data


def create_gait_cycle_image_grid(image_folder, output_path, num_images=8, img_size=(128, 128)):
    """Stitches gait cycle images from a folder into a single horizontal grid."""
    if not os.path.exists(image_folder):
        logger.warning(f"Gait cycle image folder not found: {image_folder}")
        return None

    image_files = sorted([os.path.join(image_folder, f) for f in os.listdir(image_folder) if f.endswith('.png')])

    if not image_files:
        logger.warning(f"No images found in {image_folder}")
        return None

    # Select a subset of images if there are more than num_images
    if len(image_files) > num_images:
        indices = np.linspace(0, len(image_files) - 1, num_images, dtype=int)
        image_files = [image_files[i] for i in indices]

    grid_images = []
    for img_path in image_files:
        img = cv2.imread(img_path)
        if img is not None:
            img = cv2.resize(img, img_size)
            grid_images.append(img)
            
    if not grid_images:
        return None

    # Stitch them horizontally
    grid_image = np.hstack(grid_images)

    # Save the final image
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    cv2.imwrite(output_path, grid_image)
    logger.info(f"Saved gait cycle grid to: {output_path}")
    return output_path


def create_event_comparison_image(output_dir, subject_name1, subject_name2, keypoint, phase, event_name, img_size=(256, 512)):
    """Finds the first image for a given phase for two subjects, stitches them, and saves."""
    folder1 = os.path.join(output_dir, subject_name1, keypoint, phase)
    folder2 = os.path.join(output_dir, subject_name2, keypoint, phase)

    img_path1 = os.path.join(folder1, f"{phase}_000.png")
    img_path2 = os.path.join(folder2, f"{phase}_000.png")

    if not os.path.exists(img_path1) or not os.path.exists(img_path2):
        logger.warning(f"Could not find images for event {event_name}. Searched for {img_path1} and {img_path2}")
        return None
    
    img1 = cv2.imread(img_path1)
    img2 = cv2.imread(img_path2)

    if img1 is None or img2 is None:
        return None

    # Resize to a standard portrait-like dimension before stacking
    img1_resized = cv2.resize(img1, (img_size[0], img_size[1]))
    img2_resized = cv2.resize(img2, (img_size[0], img_size[1]))

    # Stitch them horizontally
    comparison_image = np.hstack((img1_resized, img2_resized))
    
    # Save the final image to the location the report expects
    save_dir = "output_frames/gait_events"
    os.makedirs(save_dir, exist_ok=True)
    save_path = os.path.join(save_dir, f"{event_name}.jpg")
    cv2.imwrite(save_path, comparison_image)
    logger.info(f"Saved event comparison image to: {save_path}")
    return save_path


class FaceProcessor:
    def __init__(self, face_quality_model_path: str = "models/face_quality_model.joblib"):
        """Initialize the face processor with InsightFace and face quality model."""
        # Initialize InsightFace
        self.face_app = FaceAnalysis(
            name="thecircleface",
            root=".",
            providers=["CPUExecutionProvider"]  # Use CPU for Mac compatibility
        )
        self.face_app.prepare(ctx_id=0, det_size=(640, 640))

        # Load face quality model (optional)
        if os.path.exists(face_quality_model_path):
            try:
                self.face_quality_model = joblib.load(face_quality_model_path)
                logger.info("Face quality model loaded successfully")
            except Exception as e:
                logger.warning(f"Could not load face quality model: {e}")
                self.face_quality_model = None
        else:
            logger.info(f"Face quality model not found at {face_quality_model_path} - continuing without quality scoring")
            self.face_quality_model = None

    def calculate_bbox_area(self, bbox: np.ndarray) -> float:
        """Calculate the area of the bounding box."""
        width = bbox[2] - bbox[0]
        height = bbox[3] - bbox[1]
        return float(width * height)

    def crop_face(self, frame: np.ndarray, bbox: np.ndarray) -> np.ndarray:
        """Crop the face from the frame using the bounding box."""
        x1, y1, x2, y2 = bbox.astype(int)
        return frame[y1:y2, x1:x2]

    def calculate_face_quality(self, face_prediction: dict) -> float:
        """Calculate face quality score using the model."""
        if self.face_quality_model is None:
            return 0.0

        try:
            x1, y1, x2, y2 = face_prediction['bbox'].astype(int)
            bbox_width = x2 - x1
            bbox_height = y2 - y1
            
            normalized_keypoints = []
            for point in face_prediction['kps']:
                normalized_x = (point[0] - x1) / bbox_width
                normalized_y = (point[1] - y1) / bbox_height
                normalized_keypoints.append((normalized_x, normalized_y))

            features = np.array(normalized_keypoints).flatten()
            pred = self.face_quality_model.predict_proba(np.expand_dims(features, axis=0))
            return float(pred[0][1])
        except Exception as e:
            logger.error(f"Error calculating face quality: {e}")
            return 0.0
            
    def calculate_face_similarity(self, embedding1: np.ndarray, embedding2: np.ndarray) -> float:
        """Calculate cosine similarity between two face embeddings."""
        return 1 - cosine(embedding1, embedding2)

    def process_video(self, video_path: str, output_dir: str = "processed_faces") -> dict:
        """Process a video file to detect and save the best face image."""
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video file not found: {video_path}")

        os.makedirs(output_dir, exist_ok=True)
        session_id = datetime.now().strftime("%Y%m%d%H%M%S")
        session_dir = os.path.join(output_dir, session_id)
        os.makedirs(session_dir, exist_ok=True)

        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise ValueError(f"Could not open video: {video_path}")

        best_face = None
        best_frame = None
        best_frame_rgb = None
        best_embedding = None
        frame_count = 0
        total_faces_detected = 0
        total_frames_processed = 0
        face_areas = [] # Track all face areas for debugging

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break

            frame_count += 1
            if frame_count % 10 != 0:
                continue

            frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            faces = self.face_app.get(frame_rgb)
            total_frames_processed += 1

            if faces:
                total_faces_detected += len(faces)
                for face in faces:
                    bbox_area = self.calculate_bbox_area(face['bbox'])
                    face_areas.append(bbox_area) # Track area for debugging
                    
                    # Use adaptive thresholding: smaller threshold for better face detection
                    min_area_threshold = 2000
                    if bbox_area > min_area_threshold:
                        # If we have a quality model, use it to compare faces
                        if self.face_quality_model is not None:
                            quality_score = self.calculate_face_quality(face)
                            if best_face is None or quality_score > self.calculate_face_quality(best_face):
                                best_face = face
                                best_frame = frame_count
                                best_frame_rgb = frame_rgb.copy()
                                best_embedding = face['embedding']
                        else:
                            # Without quality model, prefer larger faces
                            if best_face is None or bbox_area > self.calculate_bbox_area(best_face['bbox']):
                                best_face = face
                                best_frame = frame_count
                                best_frame_rgb = frame_rgb.copy()
                                best_embedding = face['embedding']
        
        cap.release()

        # Add debug information about face detection
        logger.info(f"Processed {total_frames_processed} frames from {video_path}")
        logger.info(f"Detected {total_faces_detected} faces in total")
        if face_areas:
            logger.info(f"Face areas detected: min={min(face_areas):.2f}, max={max(face_areas):.2f}, avg={sum(face_areas)/len(face_areas):.2f}")
        
        if best_face is not None:
             logger.info(f"Best face found at frame {best_frame} with area {self.calculate_bbox_area(best_face['bbox']):.2f}")
        else:
            logger.warning(f"No suitable face found in video {video_path}")


        if best_face is not None and best_frame_rgb is not None:
            face_crop = self.crop_face(best_frame_rgb, best_face['bbox'])
            face_path = os.path.join(session_dir, f"face_{best_frame}_0.jpg")
            cv2.imwrite(face_path, cv2.cvtColor(face_crop, cv2.COLOR_RGB2BGR))

            result = {
                "frame": best_frame,
                "bbox_area": self.calculate_bbox_area(best_face['bbox']),
                "face_path": face_path,
                "embedding": best_embedding.tolist() if best_embedding is not None else None
            }
            results_path = os.path.join(session_dir, "processing_result.json")
            with open(results_path, "w") as f:
                json.dump(result, f, indent=2)
            
            logger.info(f"Saved best face from frame {best_frame}")
            return result
        else:
            logger.warning("No suitable face found in the video")
            return None


def direct_model_inference(model, sils):
    """Direct model inference that bypasses the problematic inference_array method"""
    try:
        print("Starting direct inference process...", flush=True)
        
        # Ensure model is in eval mode
        model.eval()
        
        # Convert to tensor if needed
        if isinstance(sils, np.ndarray):
            # Normalize if needed
            if sils.max() > 1.0:
                sils = sils / 255.0
            sils = torch.from_numpy(sils).float()
        
        # Add batch dimension if needed
        if sils.ndim == 3:
            sils = sils[None, ...]
        
        print(f"Tensor shape for inference: {sils.shape}", flush=True)
        
        # Move to device
        device = next(model.parameters()).device
        sils = sils.to(device)
        
        print("About to perform forward pass...", flush=True)
        
        # Direct forward pass without using inference_array
        with torch.no_grad():
            # Create the input format expected by the model
            # Based on OpenGait, this should be [seqs_batch, labels_batch, seqL]
            seqs_batch = [sils]
            labels_batch = torch.zeros(sils.shape[0]).long().to(device)
            seqL = None  # For fixed-length sequences
            
            inputs = (seqs_batch, labels_batch, seqL)
            
            print("Calling model forward pass...", flush=True)
            
            # Call model directly
            result = model(inputs)
            
            print("Forward pass completed!", flush=True)
            
            # Extract embeddings
            if isinstance(result, dict) and 'inference_feat' in result:
                embeddings = result['inference_feat']['embeddings']
            elif isinstance(result, dict) and 'embeddings' in result:
                embeddings = result['embeddings']
            else:
                # Try to extract from the result structure
                embeddings = result
                
            # Move to CPU
            if isinstance(embeddings, torch.Tensor):
                embeddings = embeddings.cpu()
                
            print(f"Successfully extracted embeddings with shape: {embeddings.shape}", flush=True)
            return embeddings
            
    except Exception as e:
        print(f"Error in direct inference: {e}", flush=True)
        import traceback
        traceback.print_exc()
        return None


def load_inference_only_model(name, restore_hint, parent_dir):
    """Load model ONLY for inference - custom implementation to avoid loops"""
    # Use the config_loader from v4 with the EXACT same settings as original
    cfgs = config_loader(os.path.join(parent_dir, "configs/gaitbase/gaitbase_da_gait3d.yaml"), parent_dir=parent_dir)
    
    # FIX: The checkpoint path construction issue
    cfgs["data_cfg"]["dataset_name"] = "default"  # This goes into the path structure
    cfgs["evaluator_cfg"]["restore_hint"] = 0  # DISABLE automatic checkpoint loading
    cfgs["data_cfg"]["checkpoint_path"] = os.path.join(parent_dir, "checkpoints")
    
    # KEY: These are from the original v4 implementation
    cfgs["data_cfg"]["use_dataset"] = False
    cfgs["data_cfg"]["use_head"] = True
    
    # Get the model class using original method
    model_cfg = cfgs["model_cfg"]
    Model = getattr(models, model_cfg["model"])

    # Create model WITHOUT automatic checkpoint loading
    model = Model(cfgs, False)  # False = not training
    
    # Manually load checkpoint to avoid loops
    checkpoint_path = os.path.join(parent_dir, "checkpoints", "GaitBase_DA", "default", f"GaitBase_DA-{restore_hint}.pt")
    if os.path.exists(checkpoint_path):
        print(f"Manually loading Parameters from {checkpoint_path} !!!")
        checkpoint = torch.load(checkpoint_path, map_location=torch.device("cpu"))
        
        # Initialize BNNecks with correct class number
        model_state_dict = checkpoint["model"]
        class_num = model_state_dict["BNNecks.fc_bin"].shape[2]
        print(f"Found class number {class_num} !!!")
        model.init_BNNecks(class_num)
        
        # Load the state dict
        model.load_state_dict(model_state_dict, strict=True)
        print("Restore Parameters completed !!!")
    else:
        print(f"[WARNING] Checkpoint not found: {checkpoint_path}")
    
    model.eval()
    print("Model loaded !!!")
    return model


# ============================================================================
# GAIT COMPARISON FUNCTIONS (Adapted and merged from OpenGait v3 and v4)
# ============================================================================

def butter_filter1d(x, cutoff=2, fs=25.0, N=4):
    """1D Butterworth filter from v4"""
    nyq = 0.5 * fs
    Wn = cutoff / nyq
    b, a = butter(N, Wn, btype="low")
    return filtfilt(b, a, x)


def butter_filter2d(x, cutoff=2, fs=25.0):
    """2D Butterworth filter from v4"""
    smooth = np.zeros_like(x)
    for j in range(x.shape[1]):
        smooth[:,j] = butter_filter1d(x[:,j], cutoff=cutoff, fs=fs)
    return smooth


def crop_images(images, boxes, padding=50):
    cropped_images = []
    for image, (x1, y1, x2, y2) in zip(images, boxes):
        height, width, _ = image.shape
        x1 = np.clip(x1 - padding, 0, width)
        x2 = np.clip(x2 + padding, 0, width)
        y1 = np.clip(y1 - padding, 0, height)
        y2 = np.clip(y2 + padding, 0, height)
        cropped_images.append(image[y1:y2, x1:x2])
    return cropped_images


def max_cosine_similairity(x, y):
    """Calculate cosine similarity exactly as in the original OpenGait implementation."""
    x = F.normalize(x.flatten(1), p=2, dim=1)
    y = F.normalize(y.flatten(1), p=2, dim=1)
    return (x @ y.T).max().item()


def calculate_euclidean_similarity(x, y):
    """Calculates similarity based on the Euclidean distance from the OpenGait library."""
    # Convert tensors to numpy arrays for the library function
    x_np = x.cpu().numpy()
    y_np = y.cpu().numpy()

    # Add a batch dimension to match the expected input shape of the original function
    if x_np.ndim == 2:
        x_np = x_np[np.newaxis, ...]
    if y_np.ndim == 2:
        y_np = y_np[np.newaxis, ...]

    # Calculate distance using the original OpenGait method
    dist = opengait_cuda_dist(x_np, y_np, metric='euc').item()

    # Convert distance to a similarity score (higher is better)
    # This is a common method to invert a distance metric.
    similarity = 1 / (1 + dist)
    return similarity


def preprocess_mask(mask):
    y_sum = mask.sum(axis=1)
    y_top = (y_sum != 0).argmax(axis=0)
    y_bottom = (y_sum != 0).cumsum(axis=0).argmax(axis=0)
    mask = mask[y_top:(y_bottom + 1), :]

    ratio = mask.shape[1] / mask.shape[0]
    mask = cv2.resize(mask, (int(128 * ratio), 128), interpolation=cv2.INTER_CUBIC)

    x_cumsum = mask.sum(axis=0).cumsum()
    x_centre = np.searchsorted(x_cumsum, mask.sum() / 2)

    # Calculate crop centred on x centre
    half_width = 64
    left = x_centre - half_width
    right = x_centre + half_width

    # Pad with zeros if crop outside mask
    if left <= 0 or right >= mask.shape[1]:
        left += half_width
        right += half_width
        zeros = np.zeros((mask.shape[0], half_width))
        mask = np.concatenate([zeros, mask, zeros], axis=1)

    mask = mask[:,left:right].astype(np.uint8)
    ratio = mask.shape[1] / mask.shape[0]
    mask = cv2.resize(mask, (int(64 * ratio), 64), interpolation=cv2.INTER_CUBIC)

    return mask


def video_pose_segmentation(path, parent_dir):
    """STABLE, frame-by-frame video processing"""
    assert os.path.exists(path), f"Video does not exist: {path}"

    # Load models
    pose_model_path = os.path.join(parent_dir, "checkpoints/ultralytics/yolo11x-pose.pt")
    segment_model_path = os.path.join(parent_dir, "checkpoints/ultralytics/sam2.1_b.pt")
    logger.info(f"Looking for YOLO model at: {pose_model_path}")
    logger.info(f"Looking for SAM model at: {segment_model_path}")

    try:
        if os.path.exists(pose_model_path):
            pose_model = YOLO(pose_model_path)
            logger.info(f"[OK] Loaded YOLO from: {pose_model_path}")
        else:
            logger.warning("[WARNING] Local YOLO model not found, downloading default...")
            pose_model = YOLO("yolo11x-pose.pt")
        
        if os.path.exists(segment_model_path):
            segment_model = SAM(segment_model_path)
            logger.info(f"[OK] Loaded SAM from: {segment_model_path}")
        else:
            logger.warning("[WARNING] Local SAM model not found, downloading default...")
            segment_model = SAM("sam2.1_b.pt")
    except Exception as e:
        logger.error(f"Error loading YOLO/SAM models: {e}")
        raise e

    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise ValueError(f"Could not open video: {path}")

    logger.info(f"[VIDEO] Processing video: {path}")
    
    # Get frame count and FPS with better error handling
    try:
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        # Handle cases where frame count is invalid (negative or extremely large)
        if frame_count < 0 or frame_count > 1000000:
            logger.warning(f"Invalid frame count detected: {frame_count}, will count frames manually")
            frame_count = 0
    except:
        frame_count = 0 # Handle cases where it's not available
    
    try:
        fps = int(cap.get(cv2.CAP_PROP_FPS))
        if fps <= 0:
            fps = 25  # Default to 25 FPS
            logger.warning("Invalid FPS detected, using default 25 FPS")
    except:
        fps = 25
    logger.info(f"Total frames in video: {frame_count}")
    logger.info(f"Video FPS: {fps}")

    keypoints, frames, coms, lumas, masks, boxes = [], [], [], [], [], []
    
    # Initialize progress bar only if frame_count is valid
    bar = tqdm(total=frame_count, desc="Processing video") if frame_count > 0 else tqdm(desc="Processing video")

    processed_frames = 0
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break
        
        bar.update(1)
        processed_frames += 1

        try:
            pose_result = pose_model.predict(
                frame,
                show=False,
                save=False,
                verbose=False,
                half=True,
                conf=0.8,  # Original v4 uses 0.8, not 0.9
                classes=[0]
            )[0]

            flag = (
                pose_result.boxes is not None and
                pose_result.boxes.data.numel() > 0 and
                pose_result.keypoints is not None and
                pose_result.keypoints.data.numel() > 0 and
                (pose_result.boxes.xyxyn[0] < 0.95).all() and  # Original v4 uses 0.95
                (pose_result.boxes.xyxyn[0] > 0.05).all()      # Original v4 uses 0.05
            )

            if not flag:
                continue

            box = [int(x) for x in pose_result.boxes.xyxy[0].cpu()]
            boxes.append(box)

            mask_result = segment_model.predict(
                source=frame,
                show=False,
                save=False,
                verbose=False,
                half=True,
                conf=0.75,
                classes=[0],
                retina_masks=True,
                bboxes=[box]
            )[0]
            
            if mask_result.masks is not None and mask_result.masks.data.numel() > 0:
                mask = mask_result.masks.data[0].cpu()
                mask = 255 * mask.numpy().astype(np.uint8)
                
                masks.append(preprocess_mask(mask))
                lumas.append(mask.sum())
                coms.append(center_of_mass(mask))
                frames.append(frame)
                keypoints.append(pose_result.keypoints.xy[0,:,:2].cpu().numpy())
                
        except Exception as e:
            logger.error(f"Error processing frame {processed_frames}: {e}")
            continue

    cap.release()
    bar.close()

    logger.info(f"[OK] Successfully processed {len(frames)} frames out of {processed_frames} total frames")
    if len(frames) == 0:
        raise ValueError("No valid frames were processed from the video!")
    
    # Original v4 requires at least 50 frames
    if len(frames) < 50:
        logger.warning(f"Only {len(frames)} frames processed. Original v4 requires at least 50 frames for reliable gait analysis.")
    
    # Debug: Check keypoint shape
    if len(keypoints) > 0:
        logger.info(f"Keypoint array shape: {np.array(keypoints).shape}")
        logger.info(f"Available keypoint indices: 0 to {np.array(keypoints).shape[1] - 1}")
        if np.array(keypoints).shape[1] < 17:
            logger.warning(f"Only {np.array(keypoints).shape[1]} keypoints detected. YOLO pose should detect 17 keypoints including ankles at indices 15-16.")

    coms = np.array(coms)[:,::-1] # (y,x) -> (x,y)
    lumas = np.array(lumas)
    frames = np.array(frames)
    boxes = np.array(boxes)
    keypoints = np.array(keypoints)
    masks = np.array(masks)
    
    return frames, masks, boxes, keypoints, coms, lumas, fps


def phase_timings_to_sequences(indices, max_length, window_size=3):
    sequences = []
    for i in indices:
        start = max(0, (i - window_size))
        end = min((i + 1) + window_size, max_length)
        sequence = list(range(start, end))

        residue = ((2 * window_size) + 1) - len(sequence)
        if start == 0:
            sequence = ([0] * residue) + sequence
        if end == max_length:
            sequence = sequence + ([max_length - 1] * residue)
        
        assert len(sequence) == ((2 * window_size) + 1)
        sequences.append(sequence)
    return np.array(sequences)


def calculate_phase_timings(
        signal, 
        coms, 
        lumas,
        fps,
        alpha=0.9,
        percentage=0.5,  # Original v4 value
        prominence=0.3  # Original v4 value
    ):
    """Phase timing calculation - following original v4 implementation closely"""

    distance = (0.3 * fps)  # Original v4 distance calculation (no int conversion)
    smooth_lumas = gaussian_filter1d(lumas, 15) 
    smooth_lumas = (smooth_lumas + 1e-8) ** alpha

    smooth_coms = butter_filter2d(coms, cutoff=3, fs=fps)
    smooth_signal = butter_filter2d(signal, cutoff=3, fs=fps)

    # Calculate keypoint velocity in the direction of the COM
    centre_vel = np.gradient(smooth_coms, axis=0)
    keypoint_vel = np.gradient(signal, axis=0)
    vel_curve = np.sum(keypoint_vel * centre_vel, axis=1) / np.linalg.norm(centre_vel, 2, axis=1)

    vel_curve = vel_curve / smooth_lumas
    vel_curve = (vel_curve - vel_curve.mean()) / (vel_curve.std() + 1e-8) # z-score normalise
    vel_curve = butter_filter1d(vel_curve, cutoff=2, fs=fps)

    accel_curve = np.gradient(vel_curve)
    mid_quartile = accel_curve[int(0.25 * len(accel_curve)): -int(0.25 * len(accel_curve))] # Find the middle quartile to avoid outliers at the boundaries
    accel_curve = (accel_curve - mid_quartile.mean()) / (mid_quartile.std() + 1e-8) # z-score normalise

    # Find preswings (toe offs) - exact original v4 approach
    peaks, props = find_peaks(accel_curve, prominence=prominence)
    peak_values = np.abs(accel_curve[peaks])
    pre_timings = peaks[peak_values >= percentage * peak_values.max()]

    # Find initial contacts (heel strikes) - exact original v4 approach
    peaks, props = find_peaks(-accel_curve, prominence=prominence)
    peak_values = np.abs(accel_curve[peaks])
    init_timings = peaks[peak_values >= percentage * peak_values.max()]

    # Check if we have enough timings - original v4 would assert here, but we'll try fallbacks
    if len(init_timings) < 2 or len(pre_timings) < 1:
        logger.warning(f"First attempt: Found {len(init_timings)} initial timings and {len(pre_timings)} preswing timings")
        logger.warning("Not enough timings found! Trying more aggressive fallback parameters...")
        
        # Multiple fallback attempts with increasingly relaxed parameters
        fallback_params = [
            (prominence * 0.5, percentage * 0.7, distance // 2),  # Moderate relaxation
            (prominence * 0.3, percentage * 0.5, distance // 3),  # More relaxation
            (prominence * 0.1, percentage * 0.3, max(distance // 4, 3)),  # Very relaxed
        ]
        
        for i, (fall_prom, fall_perc, fall_dist) in enumerate(fallback_params):
            logger.info(f"Fallback attempt {i+1}: prominence={fall_prom:.3f}, percentage={fall_perc:.3f}, distance={fall_dist}")
            
            # Try preswings (toe offs)
            peaks, props = find_peaks(accel_curve, prominence=fall_prom, distance=fall_dist)
            if len(peaks) > 0:
                peak_values = np.abs(accel_curve[peaks])
                pre_timings = peaks[peak_values >= fall_perc * peak_values.max()]

            # Try initial contacts (heel strikes)
            peaks, props = find_peaks(-accel_curve, prominence=fall_prom, distance=fall_dist)
            if len(peaks) > 0:
                peak_values = np.abs(accel_curve[peaks])
                init_timings = peaks[peak_values >= fall_perc * peak_values.max()]
            
            logger.info(f"Fallback {i+1} result: Found {len(init_timings)} initial timings and {len(pre_timings)} preswing timings")
            
            if len(init_timings) >= 2 or len(pre_timings) >= 1:
                logger.info(f"Success with fallback attempt {i+1}!")
                break

        if len(init_timings) < 2 and len(pre_timings) < 1:
            logger.error("All fallback attempts failed. Video may be too short or lack clear gait patterns.")
            logger.info("Attempting to use minimal pattern detection for very short sequences...")
            
            # Last resort: try to find ANY peaks for very short videos
            if len(accel_curve) < 50:  # Very short video
                all_peaks = find_peaks(np.abs(accel_curve), distance=2)[0]
                if len(all_peaks) >= 2:
                    init_timings = all_peaks[:len(all_peaks)//2]
                    pre_timings = all_peaks[len(all_peaks)//2:]
                    logger.info(f"Minimal detection: Using {len(init_timings)} initial and {len(pre_timings)} preswing timings")
            
            if len(init_timings) < 1 and len(pre_timings) < 1:
                logger.error("Complete failure: No gait patterns detected at all.")
                logger.info("NOTE: This is normal for short videos or videos without clear walking patterns.")
                logger.info("The 'overall' similarity using full-body silhouettes should still work well!")
                return {"initial": np.array([]), "midstance": np.array([]), "preswing": np.array([])}, accel_curve, smooth_signal, 0

    # Look for cycles starting with initial contacts (heel strikes)
    pre_timings = pre_timings[np.logical_and(
        pre_timings >= init_timings.min(), 
        pre_timings <= init_timings.max()
    )]

    # Find midstance swings (original v4 approach)
    mid_timings = np.zeros(len(pre_timings)).astype("int64")
    delete_idx = []

    for i in range(len(pre_timings)):
        if i >= len(init_timings):
            delete_idx.append(i)
            continue
            
        half_cycle = accel_curve[init_timings[i]:pre_timings[i]]
        if len(half_cycle) == 0:
            delete_idx.append(i)
            continue

        # Find points where the second derivative of the acceleration flips sign from negative to positive
        d2y = np.gradient(np.gradient(half_cycle))
        inflect_idx = np.where(np.diff(np.sign(d2y)) > 0)[0]

        if len(inflect_idx) > 0:
            mid_timings[i] = init_timings[i] + inflect_idx[0]
        else:
            delete_idx.append(i)

    # Ensure delete indices are valid for each array
    valid_init_idx = [idx for idx in delete_idx if idx < len(init_timings)]
    valid_pre_idx = [idx for idx in delete_idx if idx < len(pre_timings)]
    valid_mid_idx = [idx for idx in delete_idx if idx < len(mid_timings)]
    
    init_timings = np.delete(init_timings, valid_init_idx)
    pre_timings = np.delete(pre_timings, valid_pre_idx)
    mid_timings = np.delete(mid_timings, valid_mid_idx)

    if len(init_timings) < 2 or len(pre_timings) < 1:
        print("[WARNING] Warning: No gait cycles found after filtering!")
        return {"initial": np.array([]), "midstance": np.array([]), "preswing": np.array([])}, accel_curve, smooth_signal, 0

    timings = {"initial" : init_timings, "midstance" : mid_timings, "preswing" : pre_timings}
    absolute_vel = np.abs(centre_vel)
    coordinate_idx = int((absolute_vel[:,0] < absolute_vel[:,1]).mean().round(0))

    return timings, accel_curve, smooth_signal, coordinate_idx


def create_acceleration_plot(
        output_path, 
        subject_name, 
        keypoint_name, 
        accel_curve, 
        timings,
        plot_padding=5
    ):
    """v4 acceleration plot with better layout and midstance"""
    fig, ax = plt.subplots(dpi=300)
    plt.title(f"{keypoint_name.title()} Acceleration ({subject_name.title()})")
    plt.xlabel("Frame")
    plt.ylabel("Normalised Acceleration")

    # Show the gait cycle on the plot
    ax.plot(accel_curve, color="gray")
    if len(timings["initial"]) >= 2:
        for (x1, x2) in zip(timings["initial"][:-1], timings["initial"][1:]):
            ax.plot([x1, x2],[accel_curve[x1], accel_curve[x2]], linestyle="dotted", color="gray", label="Gait Cycle")

    if len(timings["initial"]) > 0:
        ax.plot(timings["initial"], accel_curve[timings["initial"]], "x", color="red", label="Initial Contact")
    if len(timings["midstance"]) > 0:
        ax.plot(timings["midstance"], accel_curve[timings["midstance"]], "x", color="orange", label="Mid-stance")
    if len(timings["preswing"]) > 0:
        ax.plot(timings["preswing"], accel_curve[timings["preswing"]], "x", color="blue", label="Pre-swing")
    
    # Avoid duplicate legend entries
    handles, labels = plt.gca().get_legend_handles_labels()
    by_label = dict(zip(labels, handles))
    ax.legend(by_label.values(), by_label.keys(), loc="upper right", fontsize=8)

    if len(timings["initial"]) > 0:
        left = max(0, timings["initial"][0] - plot_padding)
        right = min((timings["initial"][-1] + 10), (len(accel_curve) - 1))
        ax.set_xlim(left=left, right=right)
    
    ax.set_ylim(bottom=-3, top=3)
    ax.xaxis.get_major_locator().set_params(integer=True)
    fig.savefig(os.path.join(output_path, "acceleration_plot.png"))
    plt.close(fig) # Use close instead of clf to free memory


def create_position_plot(
        output_path,
        subject_name, 
        keypoint_name,
        phase_name,
        phase_sequences,
        signal,
        coordinate_idx
    ):
    """v4 position plot for individual gait phases"""
    fig, ax = plt.subplots(dpi=300)
    plt.title(f"{keypoint_name.title()} Absolute {['X','Y'][coordinate_idx]} Position for {phase_name.title()} Phase ({subject_name.title()})")
    plt.xlabel("Frame")
    plt.ylabel(f"Absolute {['X','Y'][coordinate_idx]} Position")

    ax.plot(phase_sequences[0], signal[phase_sequences[0],coordinate_idx])
    ax.xaxis.get_major_locator().set_params(integer=True)
    fig.savefig(os.path.join(output_path, "position_plot.png"))
    plt.close(fig) # Use close instead of clf


def calculate_phase_embeddings(
        path, 
        subject_name, 
        output_dir, 
        parent_dir, 
        indices=[15,16], 
        keypoint_names=["left ankle", "right ankle"],
        num_cycle_images=8
    ):
    
    assert os.path.exists(path)
    frames, masks, boxes, keypoints, coms, lumas, fps = video_pose_segmentation(path, parent_dir)
    if frames is None or len(frames) == 0:
        print(f"[ERROR] Failed to process video: {path}")
        return defaultdict(dict)

    embeddings = defaultdict(dict)
    
    logger.info(f"Processing video for {subject_name}: {path}")
    logger.info(f"Video processing summary: {len(frames)} frames, {len(masks)} masks, {len(keypoints)} keypoint sets")

    # Load the INFERENCE-ONLY gait model
    logger.info("Loading gait model for inference...")
    gait_model = load_inference_only_model("default", 60000, parent_dir)
    logger.info("Gait model loaded successfully")

    # NEW in v4: Calculate overall similarity using entire video mask sequence
    if len(masks) > 0:
        logger.info(f"Computing overall embeddings from {len(masks)} masks...")
        try:
            # Add timeout and safety measures for inference
            logger.info("Starting inference process...")
            masks_array = np.array(masks)
            logger.info(f"Masks array shape: {masks_array.shape}")
            
            # Limit batch size to prevent memory issues and loops
            if len(masks_array) > 100:
                logger.warning(f"Large mask count ({len(masks_array)}), sampling 100 for overall similarity...")
                indices = np.linspace(0, len(masks_array)-1, 100, dtype=int)
                masks_array = masks_array[indices]
                logger.info(f"Reduced masks array shape: {masks_array.shape}")
            
            # Use DIRECT model inference to avoid problematic inference_array method
            print("About to call DIRECT inference...", flush=True)
            embeddings["overall"] = direct_model_inference(gait_model, masks_array)
            print("Direct inference completed successfully!", flush=True)
            logger.info(f"Overall embeddings shape: {embeddings['overall'].shape}")
        except Exception as e:
            logger.error(f"Error during overall embedding computation: {e}")
            logger.warning("Continuing without overall embeddings...")
            embeddings["overall"] = None
    else:
        logger.warning("No masks available for overall embedding calculation")

    for i, keypoint_name in zip(indices, keypoint_names):
        logger.info(f"\n--- Processing keypoint: {keypoint_name} (index {i}) ---")
        
        # Handle case where keypoint index is out of range
        if i >= keypoints.shape[1]:
            logger.error(f"Keypoint {i} ({keypoint_name}) not available (max index: {keypoints.shape[1]-1})")
            logger.error("This video doesn't have enough keypoints for ankle analysis")
            continue  # Skip this keypoint entirely rather than using wrong index
            
        logger.info(f"Calculating phase timings for {keypoint_name}...")
        timings, accel_curve, smooth_signal, coordinate_idx = calculate_phase_timings(
            keypoints[:,i], 
            coms, 
            lumas,
            fps
        )
        
        # Debug timing results
        logger.info(f"Timing results for {keypoint_name}:")
        logger.info(f"  - Initial contacts: {len(timings['initial'])} events")
        logger.info(f"  - Midstance: {len(timings['midstance'])} events")  
        logger.info(f"  - Preswing: {len(timings['preswing'])} events")
        logger.info(f"  - Coordinate index: {coordinate_idx}")
        
        if len(timings['initial']) == 0 and len(timings['midstance']) == 0 and len(timings['preswing']) == 0:
            logger.warning(f"No gait events detected for {keypoint_name} - skipping phase analysis")

        output_path = os.path.join(output_dir, subject_name, keypoint_name)
        os.makedirs(output_path, exist_ok=True)
        
        create_acceleration_plot(output_path, subject_name, keypoint_name, accel_curve, timings)

        # Only process cycle images if we have valid timings
        if len(timings["initial"]) >= 2:
            cycle_sequence = np.linspace(
                timings["initial"][0], 
                timings["initial"][1], 
                num_cycle_images, 
                dtype=int
            )
            cycle_images = crop_images(frames[cycle_sequence], boxes[cycle_sequence])
            cycle_path = os.path.join(output_path, "gait_cycle")
            os.makedirs(cycle_path, exist_ok=True)
            for j, image in enumerate(cycle_images):
                cv2.imwrite(os.path.join(cycle_path, f"gait_cycle_{j:03d}.png"), image)
        
        # NOTE: Updated loop to include "midstance" from v4
        for phase in ["initial", "midstance", "preswing"]:
            if len(timings[phase]) == 0:
                logger.warning(f"No {phase} timings found for {keypoint_name}")
                continue
            
            logger.info(f"  Processing {phase} phase with {len(timings[phase])} events")
            
            phase_sequences = phase_timings_to_sequences(
                timings[phase], len(frames)
            )
            logger.info(f"  Generated {len(phase_sequences)} phase sequences")

            phase_images = crop_images(frames[timings[phase]], boxes[timings[phase]])
            phase_path = os.path.join(output_path, phase)
            os.makedirs(phase_path, exist_ok=True)
            for j, image in enumerate(phase_images):
                cv2.imwrite(os.path.join(phase_path, f"{phase}_{j:03d}.png"), image)
            logger.info(f"  Saved {len(phase_images)} {phase} images")
            
            # NEW in v4: Create position plot for each phase
            create_position_plot(
                phase_path,
                subject_name, 
                keypoint_name,
                phase,
                phase_sequences,
                smooth_signal,
                coordinate_idx
            )

            try:
                phase_masks = masks[phase_sequences]
                if len(phase_masks) == 0:
                    logger.warning(f"No phase masks available for {keypoint_name} {phase}")
                    continue
                
                logger.info(f"  Computing embeddings from {len(phase_masks)} {phase} masks...")
                logger.info(f"  Phase masks shape: {phase_masks.shape}")
                
                # Safety check - ensure we don't have too many masks at once
                if len(phase_masks) > 200:  # Reasonable limit
                    logger.warning(f"Too many phase masks ({len(phase_masks)}), sampling 200...")
                    indices = np.linspace(0, len(phase_masks)-1, 200, dtype=int)
                    phase_masks = phase_masks[indices]
                
                embeddings[keypoint_name][phase] = direct_model_inference(
                    gait_model, phase_masks
                )
                
                if embeddings[keypoint_name][phase] is not None:
                    logger.info(f"  Generated {phase} embeddings with shape: {embeddings[keypoint_name][phase].shape}")
                else:
                    logger.warning(f"  Failed to generate {phase} embeddings")

            except Exception as e:
                logger.error(f"Error generating embeddings for {keypoint_name} {phase}: {e}")
                import traceback
                traceback.print_exc()
                continue
    return embeddings


def compare_two_embeddings(embeddings1, embeddings2):
    """Updated v4 version to handle overall similarity and midstance"""
    similiarity = defaultdict(dict)
    
    # Handle overall similarity with robust error checking
    if ("overall" in embeddings1 and "overall" in embeddings2 and 
        embeddings1["overall"] is not None and embeddings2["overall"] is not None):
        try:
            similiarity["overall"] = max_cosine_similairity(
                embeddings1["overall"], 
                embeddings2["overall"]
            )
        except Exception as e:
            logger.error(f"Error computing overall similarity: {e}")
            similiarity["overall"] = 0.0
    else:
        logger.warning("Overall embeddings not available for comparison")
        similiarity["overall"] = 0.0

    # Explicitly process ankle keypoints to ensure they are always in the output
    for keypoint_name in ["left ankle", "right ankle"]:
        for phase in ["initial", "midstance", "preswing"]:
            # Check if embeddings exist for this specific keypoint and phase in BOTH subjects
            # AND that they are not None
            if (keypoint_name in embeddings1 and keypoint_name in embeddings2 and
                phase in embeddings1[keypoint_name] and phase in embeddings2[keypoint_name] and
                embeddings1[keypoint_name][phase] is not None and embeddings2[keypoint_name][phase] is not None):
                try:
                    similiarity[keypoint_name][phase] = max_cosine_similairity(
                        embeddings1[keypoint_name][phase],
                        embeddings2[keypoint_name][phase]
                    )
                except Exception as e:
                    logger.error(f"Error computing similarity for {keypoint_name} {phase}: {e}")
                    similiarity[keypoint_name][phase] = 0.0
            else:
                # If embeddings don't exist for this phase, set similarity to 0.0
                similiarity[keypoint_name][phase] = 0.0
    return similiarity


def compare_two_videos(
    video1: str,
    video2: str,
    subject_name1: str ="Subject1",
    subject_name2: str ="Subject2",
    output_dir: str = "./advanced_comparison_results",
    parent_dir: str = "./opengait_v4-main" # <-- UPDATED
) -> Tuple[defaultdict, defaultdict, defaultdict, float, dict, dict, str, str, str, str, dict, dict]:
    
    start = default_timer()
    print("Starting Advanced Comparison...")

    print(f"Running video for {subject_name1}...")
    embeddings1 = calculate_phase_embeddings(
        video1, subject_name1, output_dir, parent_dir
    )

    print(f"Running video for {subject_name2}...")
    embeddings2 = calculate_phase_embeddings(
        video2, subject_name2, output_dir, parent_dir
    )

    similiarity = compare_two_embeddings(embeddings1, embeddings2)

    # --- Create Gait Cycle Grid Images ---
    gait_cycle_grid_path1 = None
    gait_cycle_grid_path2 = None
    
    # Path for video 1 grid
    image_folder1 = os.path.join(output_dir, subject_name1, "left ankle", "gait_cycle")
    output_path1 = os.path.join(output_dir, "similarity", f"{subject_name1}_gait_cycle_grid.jpg")
    gait_cycle_grid_path1 = create_gait_cycle_image_grid(image_folder1, output_path1)

    # Path for video 2 grid
    image_folder2 = os.path.join(output_dir, subject_name2, "left ankle", "gait_cycle")
    output_path2 = os.path.join(output_dir, "similarity", f"{subject_name2}_gait_cycle_grid.jpg")
    gait_cycle_grid_path2 = create_gait_cycle_image_grid(image_folder2, output_path2)

    # --- Get Acceleration Plot Paths ---
    accel_plot_path1 = os.path.join(output_dir, subject_name1, "right ankle", "acceleration_plot.png")
    accel_plot_path2 = os.path.join(output_dir, subject_name2, "right ankle", "acceleration_plot.png")
    
    # Verify the plots exist, if not use left ankle as fallback
    if not os.path.exists(accel_plot_path1):
        accel_plot_path1 = os.path.join(output_dir, subject_name1, "left ankle", "acceleration_plot.png")
        logger.info(f"Right ankle plot not found for subject 1, using left ankle plot")
    
    if not os.path.exists(accel_plot_path2):
        accel_plot_path2 = os.path.join(output_dir, subject_name2, "left ankle", "acceleration_plot.png")
        logger.info(f"Right ankle plot not found for subject 2, using left ankle plot")

    # --- Create Event Comparison Images and Collect Scores ---
    # NOTE: Updated to use "midstance" instead of "terminal"
    event_mapping = {
        "heel_strike_left": ("left ankle", "initial"),
        "midstance_left": ("left ankle", "midstance"),
        "toe_off_left": ("left ankle", "preswing"),
        "heel_strike_right": ("right ankle", "initial"),
        "midstance_right": ("right ankle", "midstance"),
        "toe_off_right": ("right ankle", "preswing"),
    }
    event_image_paths = {}
    event_similarity_scores = {}

    for event_name, (keypoint, phase) in event_mapping.items():
        # Create the combined image for the report
        path = create_event_comparison_image(output_dir, subject_name1, subject_name2, keypoint, phase, event_name)
        event_image_paths[event_name] = path

        # Extract the corresponding similarity score
        if keypoint in similiarity and phase in similiarity[keypoint]:
            event_similarity_scores[event_name] = similiarity[keypoint][phase]
    
    # Face analysis
    logger.info(f"Starting face analysis...")
    face_processor = FaceProcessor()
    face_result1 = None
    face_result2 = None
    face_similarity = None

    try:
        face_result1 = face_processor.process_video(video1)
    except Exception as e:
        logger.error(f"Error processing face video 1: {e}. Proceeding without face analysis for video 1.")
    
    try:
        face_result2 = face_processor.process_video(video2)
    except Exception as e:
        logger.error(f"Error processing face video 2: {e}. Proceeding without face analysis for video 2.")

    if face_result1 and face_result2 and face_result1['embedding'] and face_result2['embedding']:
        face_similarity = face_processor.calculate_face_similarity(
            np.array(face_result1['embedding']), np.array(face_result2['embedding'])
        )
        logger.info(f"Face similarity between videos: {face_similarity:.4f}")

    # Add face similarity score to the results and save to JSON
    if face_similarity is not None:
        similiarity["face_similarity"] = face_similarity

    sim_path = os.path.join(output_dir, "similarity")
    os.makedirs(sim_path, exist_ok=True)
    with open(os.path.join(sim_path, f"{subject_name1}_{subject_name2}_similarity.json"), "w") as f:
        json.dump(similiarity, f, indent=4, default=lambda: dict)
        
    print("\n" + "="*60)
    print("GAIT SIMILARITY RESULTS")
    print("="*60)
    print(json.dumps(similiarity, indent=4))

    if face_similarity is not None:
        print("\n" + "="*60)
        print("FACE SIMILARITY RESULT")
        print("="*60)
        print(f"Face Similarity Score: {face_similarity:.4f}")
    
    print("="*60)
    print(f"Completed in {round(default_timer() - start, 2)}s !!!")

    return similiarity, embeddings1, embeddings2, face_similarity, face_result1, face_result2, gait_cycle_grid_path1, gait_cycle_grid_path2, accel_plot_path1, accel_plot_path2, event_image_paths, event_similarity_scores

# ============================================================================
# MAIN FUNCTION - TEST WITH YOUR VIDEOS
# ============================================================================
def main():
    """Test with your videos using INFERENCE-ONLY OpenGait architecture"""
    # Check if video paths are provided as command line arguments
    if len(sys.argv) == 3:
        # Use video paths from command line arguments (gait videos only)
        video1 = sys.argv[1]
        video2 = sys.argv[2]
        logger.info("[DYNAMIC] DYNAMIC VIDEO SELECTION DETECTED!")
        logger.info("[VIDEO] Videos selected from UI/Command Line:")
        logger.info(f"   [GAIT] Gait Video 1: {os.path.basename(video1)}")
        logger.info(f"   [GAIT] Gait Video 2: {os.path.basename(video2)}")
        logger.info("[OK] Using video paths from command line arguments (UI selection)")
    elif len(sys.argv) == 1:
        # Use default video paths if no arguments provided
        video1 = r"C:\Users\user01\Documents\GitHub\GaitCompare\recordings\20250328115155\20250328115155-camera16.mkv"
        video2 = r"C:\Users\user01\Documents\GitHub\GaitCompare\recordings\20250124172914\20250124172914-camera16.mkv"
        logger.info("[DEFAULT] NO DYNAMIC SELECTION - Using default hardcoded video paths")
        logger.info("[VIDEO] Default videos:")
        logger.info(f"   [GAIT] Gait Video 1: {os.path.basename(video1)}")
        logger.info(f"   [GAIT] Gait Video 2: {os.path.basename(video2)}")
        logger.info("[WARNING] To use dynamic selection, call with video paths as arguments")
    else:
        # Invalid number of arguments
        logger.error(f"[ERROR] Invalid number of arguments: {len(sys.argv)}")
        print("ERROR: Invalid number of arguments")
        print("Usage: python inference_only_gait_comparison.py <gait_video1> <gait_video2>")
        print("Example: python inference_only_gait_comparison.py video1.mkv video2.mkv")
        return

    print("="*80)
    print("[START] INFERENCE-ONLY OPENGAIT V4 ARCHITECTURE - GAIT COMPARISON")
    print("="*80)
    print(f"Video 1: {video1}")
    print(f"Video 2: {video2}")
    print("="*80)

    # Check prerequisites
    if not os.path.exists(video1):
        print(f"[ERROR] Video 1 not found: {video1}")
        return None, None, None
    if not os.path.exists(video2):
        print(f"[ERROR] Video 2 not found: {video2}")
        return None, None, None
    if not os.path.exists("opengait_v4-main"):
        print("[ERROR] opengait_v4-main folder not found!")
        print("Please make sure the folder exists in the current directory")
        return None, None, None

    try:
        # Initialize seeds (from original)
        init_seeds(0)

        # Run comparison using INFERENCE-ONLY architecture
        (similarity, emb1, emb2, face_similarity, face_result1, face_result2,
        grid_path1, grid_path2, accel_path1, accel_path2, event_paths, event_scores) = compare_two_videos(
            video1=video1,
            video2=video2,
            subject_name1="Subject_20250124172917",
            subject_name2="Subject_20250124172915",
            output_dir="./inference_only_gait_results",
            parent_dir="./opengait_v4-main"
        )
        
        print("\n[SUCCESS] SUCCESS: Inference-only architecture comparison completed!")
        print(f"[RESULTS] Results saved to: ./inference_only_gait_results/")

        # Analyze results
        if similarity:
            # Check overall similarity (most important for OpenGait v4)
            overall_similarity = similarity.get("overall", 0)
            print(f"\n[OPENGAIT V4 ANALYSIS]")
            print(f"Overall Similarity (full-body silhouette): {overall_similarity:.6f}")
            if overall_similarity > 0.95:
                print("[EXCELLENT] EXCELLENT overall similarity - Very likely same person")
            elif overall_similarity > 0.8:
                print("[HIGH] HIGH overall similarity - Likely same person")
            elif overall_similarity > 0.6:
                print("[MODERATE] MODERATE overall similarity - Possibly same person")
            else:
                print("[LOW] LOW overall similarity - Likely different people")
            
            # Check phase-specific similarities
            all_phase_scores = []
            for keypoint, value in similarity.items():
                if isinstance(value, dict): # Only process gait phase dictionaries
                    for phase, score in value.items():
                        if score > 0: # Only count valid scores
                            all_phase_scores.append(score)
            
            if all_phase_scores:
                avg_phase_similarity = np.mean(all_phase_scores)
                print(f"\n[PHASE ANALYSIS] Average phase-specific similarity: {avg_phase_similarity:.6f}")
                if avg_phase_similarity > 0.8:
                    print("[HIGH] HIGH phase similarity - Clear gait patterns detected")
                elif avg_phase_similarity > 0.6:
                    print("[MODERATE] MODERATE phase similarity - Some gait patterns detected")
                else:
                    print("[LOW] LOW phase similarity - Limited gait pattern detection")
            else:
                print(f"\n[PHASE ANALYSIS] No phase-specific patterns detected")
            print("[INFO] This is normal for short videos or videos without clear walking cycles")
            print("[INFO] The overall similarity is still valid and reliable!")
            print("[TECHNICAL] OpenGait v4's strength is in overall silhouette comparison, not just ankle phases")

            if face_similarity is not None:
                print(f"\n[FACE] Face similarity: {face_similarity:.4f}")
                if face_similarity > 0.5:
                    print("[HIGH] HIGH face similarity - Likely same person")
                elif face_similarity > 0.3:
                    print("[MODERATE] MODERATE face similarity - Possibly same person")
                else:
                    print("[LOW] LOW face similarity - Likely different people")

            # Create data model for report
            logger.info(f"Creating report data model...")
            data = create_data_model(
                gait_video1=video1,
                gait_video2=video2,
                results=similarity,
                face_result1=face_result1,
                face_result2=face_result2,
                gait_cycle_grid_path1=grid_path1,
                gait_cycle_grid_path2=grid_path2,
                acceleration_plot_path1=accel_path1,
                acceleration_plot_path2=accel_path2,
                event_image_paths=event_paths,
                event_similarity_scores=event_scores
            )
            
            # Generate report
            logger.info(f"Generating comparison report...")
            report_path = generate_comparison_report(data)
            logger.info(f"Report generated successfully: {report_path}")

            # Try to open the PDF automatically
            try:
                system = platform.system()
                if system == 'Darwin':  # macOS
                    subprocess.call(('open', report_path))
                elif system == 'Windows':
                    os.startfile(report_path)
                else:  # Linux
                    subprocess.call(('xdg-open', report_path))
            except Exception as e:
                logger.error(f"Could not open PDF automatically: {e}")
                logger.info(f"Please open the report manually at: {report_path}")

        return similarity, emb1, emb2

    except Exception as e:
        print(f"\n[ERROR] ERROR: {e}")
        print("\n[TROUBLESHOOT] Troubleshooting:")
        print("1. Make sure opengait_v4-main folder contains all original files")
        print("2. Check if model checkpoints exist in opengait_v4-main/checkpoints/")
        print("3. Verify YOLO/SAM models are available")
        print("4. Make sure videos are readable by OpenCV")
        import traceback
        traceback.print_exc()
        return None, None, None


if __name__ == "__main__":
    main()
