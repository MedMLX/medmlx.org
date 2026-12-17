// Plain-language model cards, with release README excerpts supporting each fact.
// The checker validates sources and release versions; summaries need editorial review.
// Keep implementation details in the linked repository.
export const modelCards = {
  "mlx-reason-ct": {
    "version": "0.10.0",
    "rows": [
      [
        "Input",
        {
          "text": "One 3D chest or abdomen CT scan saved as a NIfTI file, in Hounsfield units.",
          "sources": [
            "| 3D CT · NIfTI | Reports and CT question answering |",
            "one finite, scalar 3D CT in NIfTI with Hounsfield units and a coded spatial transform."
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A structured report or an answer to a question, with optional reasoning.",
          "sources": [
            "| 3D CT · NIfTI | Reports and CT question answering |",
            "Set `anatomy_region=\"abdomen\"` for abdominal CT, or use `prompt` to ask a question."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Use one NIfTI scan at a time. DICOM files, 2D images and video are not supported.",
        "sources": [
          "**Unsupported:** DICOM, 2D images, video and multi-volume prompts."
        ]
      },
      {
        "text": "Crop whole-body scans to the chest or abdomen before running. Allow memory beyond the MLX peak for preprocessing and macOS.",
        "sources": [
          "Crop whole-body scans to the chest or abdomen before running.",
          "Allow memory beyond the MLX peak for preprocessing, macOS and other applications."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"MLX-Reason-CT","weight":0,"peak":"12.5 GB","input":"A chest or abdomen report"}],
        "sources": [
          "| `mlx-reason-ct` | 17.4 GB | 12.5 GB | A chest or abdomen report |"
        ]
      }
    ],
    "weights": [
      {
        "name": "MLX-Reason-CT",
        "url": "https://huggingface.co/MedMLX/MLX-Reason-CT",
        "revision": "5e5b5202fd04ac9f63ede203ebc9327aa676ae94",
        "size": "17.4 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/mlx-reason-ct/blob/v0.10.0/LICENSE). NVIDIA model materials and weights: OpenMDW-1.1.",
      "sources": [
        "Port contributions: [Apache-2.0](https://github.com/MedMLX/mlx-reason-ct/blob/v0.10.0/LICENSE). NVIDIA model materials and weights: OpenMDW-1.1. See [third-party notices](https://github.com/MedMLX/mlx-reason-ct/blob/v0.10.0/THIRD_PARTY_NOTICES.md)."
      ]
    }
  },
  "fdg-pet-ct-mlx": {
    "version": "0.6.0",
    "rows": [
      [
        "Input",
        {
          "text": "A CT scan, matching organ labels, and tissue and scanner settings.",
          "sources": [
            "Aligned CT + organ labels + profiles"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A simulated PET scan with FDG uptake values.",
          "sources": [
            "Synthetic PET SUV volume"
          ]
        }
      ],
      [
        "Model download",
        {
          "text": "No model files need to be downloaded.",
          "sources": [
            "No model weights are needed."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "The CT scan and organ labels must already line up.",
        "sources": [
          "Aligned CT + organ labels + profiles",
          "Volumes are never registered or resampled."
        ]
      },
      {
        "text": "You supply the tissue uptake values and scanner settings; none are included.",
        "sources": [
          "The package ships no tissue statistics or scanner presets."
        ]
      },
      {
        "text": "Creates simulated PET images. Scanner acquisition and reconstruction are not modeled.",
        "sources": [
          "Synthesis is in image space, without projection physics or reconstruction."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"FDG PET/CT","weight":null,"peak":"1.4 GB","input":"400×400×284 whole-body CT"}],
        "sources": [
          "| `fdg-pet-ct` | None | 1.4 GB | 400×400×284 whole-body CT |"
        ]
      }
    ],
    "weights": [],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/fdg-pet-ct-mlx/blob/v0.6.0/LICENSE).",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/fdg-pet-ct-mlx/blob/v0.6.0/LICENSE). See [third-party notices](https://github.com/MedMLX/fdg-pet-ct-mlx/blob/v0.6.0/THIRD_PARTY_NOTICES.md)."
      ]
    }
  },
  "nnunet-mlx": {
    "version": "0.12.0",
    "rows": [
      [
        "Input",
        {
          "text": "One or more scans saved as NIfTI files, depending on the model.",
          "sources": [
            "NIfTI channels"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A segmentation map, with optional maps showing the probability of each label.",
          "sources": [
            "Segmentation and optional probabilities"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Models that use several scans need them aligned and supplied by channel name.",
        "sources": [
          "| `nnunet-autopet` | `autopet` | `image_paths={\"ct\": ..., \"pet\": ...}`: co-registered CT and SUV PET |",
          "| `nnunet-brats2021` | `brats` | `image_paths={\"t1\": ..., \"t1ce\": ..., \"t2\": ..., \"flair\": ...}`: co-registered MRI |"
        ]
      },
    ],
    "measurements": [
      {
        "table": [{"model": "Liver CT", "weight": 0, "peak": "5.6 GB", "input": "768×768×101 abdominal CT"}, {"model": "Pancreas CT", "weight": 2, "peak": "7.2 GB", "input": "768×768×101 abdominal CT"}, {"model": "PET/CT lesions", "weight": 1, "peak": "4.8 GB", "input": "400×400×284 whole-body PET/CT"}, {"model": "Brain tumor MRI", "weight": 3, "peak": "7.5 GB", "input": "240×240×155 brain MRI"}, {"model": "Head tissue MRI or CT (SIAM v4)", "weight": 4, "peak": "9.9 GB", "input": "Full-head T1 MRI, one fold"}],
        "sources": [
          "| `nnunet-liver` | 125 MB | 5.6 GB | 768×768×101 abdominal CT |",
            "| `nnunet-pancreas` | 410 MB | 7.2 GB | 768×768×101 abdominal CT |",
            "| `nnunet-brats2021` | 628 MB | 7.5 GB | 240×240×155 four-sequence brain MRI |",
            "| `nnunet-autopet` | 2.0 GB | 4.8 GB | 400×400×284 whole-body PET/CT |",
          "| `siam-v4` | 0.4–20.4 GB (selective) | 9.9 GB | 192×192×160 T1 MRI, one fold, 0.5 mm `Head_P2` stage |"
        ]
      }
    ],
    "weights": [
      {
        "name": "Liver CT",
        "url": "https://huggingface.co/MedMLX/nnunet-liver-mlx",
        "revision": "0cb76a54e3ac55c2ae7e55a43a70a2c40a3e76d5",
        "size": "0.1 GB"
      },
      {
        "name": "PET/CT lesions",
        "url": "https://huggingface.co/MedMLX/nnunet-autopet-mlx",
        "revision": "655190e49d0bb8cced452984fb458f2f69cd5348",
        "size": "2.0 GB"
      },
      {
        "name": "Pancreas CT",
        "url": "https://huggingface.co/MedMLX/nnunet-pancreas-mlx",
        "revision": "6bbcfea84c4a317b9deb8854eafb7392cd0cc8a6",
        "size": "0.4 GB"
      },
      {
        "name": "Brain tumor MRI",
        "url": "https://huggingface.co/MedMLX/nnunet-brats-mlx",
        "revision": "b77b65309ac6f3cd747d5b849700ee866eac220a",
        "size": "0.6 GB"
      },
      {
        "name": "Head tissue MRI or CT (SIAM v4)",
        "url": "https://huggingface.co/RomainValabregue/siam-model-v04",
        "revision": "e8f482dbae230d2b7276cfd1f9ec5942cb6ab781",
        "size": "20.4 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/nnunet-mlx/blob/v0.12.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/nnunet-mlx/blob/v0.12.0/LICENSE). See [third-party notices](https://github.com/MedMLX/nnunet-mlx/blob/v0.12.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "siam": {
    "version": "0.12.0",
    "rows": [
      [
        "Input",
        {
          "text": "One 3D head scan saved as a NIfTI file: MRI of any contrast, or CT.",
          "sources": [
            "| `siam-v4` | `siam_v4` | `image_path`: one head MRI of any contrast, or CT | [RomainValabregue/siam-model-v04](https://huggingface.co/RomainValabregue/siam-model-v04) (selective) |",
            "NIfTI channels"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A label map of eight head tissues on the input scan’s grid: gray matter, thalamus, deep nuclei, white matter, cerebellum, CSF, skull and head. `regions=` divides tissues into sub-regions, and `regroup_regions=True` merges them into one map with cortical areas, plus a map of the lobes.",
          "sources": [
            "default runs the 1 mm → 0.5 mm tissue cascade (8 foreground tissue classes: `GM`, `Thal`, `deep_nuclei`, `WM`, `Cereb`, `CSF`, `Skull`, `Head`).",
            "`regions=` accepts `\"none\"`, `\"all\"`, or a subset of `CSF`, `GM_allen`, `GM_AssN`, `WM`, `Cereb`, `deep_nuclei`, `Thal`, `Head`, `Skull`, and `Lesion`.",
            "`regroup_regions=True` merges only the requested sub-regions into `All_lab_Allen_*` or `All_lab_AssN_*` plus `Lobes_*` using the pinned upstream CSV tables"
          ]
        }
      ],
      [
        "Version",
        {
          "text": "SIAM v4, from the original `siam-pred -m 4`. SIAM v0.3 stays available as `siam`.",
          "sources": [
            "**SIAM v4** (`siam-v4`) ports upstream `siam-pred -m 4`",
            "separately from `siam` v0.3, leaving v0.3 weights and defaults unchanged."
          ]
        }
      ],
      [
        "Run",
        {
          "text": "In Python, `nnunet_mlx.named_models.siam_v4.run()` takes `image_path` and `output_dir` and returns the label map as `outputs[\"mask\"]`. In MedMLX the model is `siam-v4`.",
          "sources": [
            "| `siam-v4` | `siam_v4` | `image_path`: one head MRI of any contrast, or CT | [RomainValabregue/siam-model-v04](https://huggingface.co/RomainValabregue/siam-model-v04) (selective) |",
            "Every `run` takes `output_dir`, `weights_path` and `overwrite`, and returns the label map on the input grid as `outputs[\"mask\"]`",
            "Use the [MedMLX MCP server](https://github.com/MedMLX/medmlx/blob/main/docs/mcp.md) to run the named models from an MCP client."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "By default a 1 mm model runs first and a 0.5 mm model refines it. `lowres=True` runs the 1 mm model alone.",
        "sources": [
          "default runs the 1 mm → 0.5 mm tissue cascade",
          "`lowres=True` runs the 1 mm tissue model alone"
        ]
      },
      {
        "text": "Each run downloads only the weights its mode and regions need.",
        "sources": [
          "downloads only the safetensors folds and metadata needed for the requested mode and regions"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"SIAM v4","weight":0,"peak":"9.9 GB","input":"Full-head T1 MRI, one fold"}],
        "sources": [
          "| `siam-v4` | 0.4–20.4 GB (selective) | 9.9 GB | 192×192×160 T1 MRI, one fold, 0.5 mm `Head_P2` stage |"
        ]
      }
    ],
    "weights": [
      {
        "name": "SIAM v4 weights",
        "url": "https://huggingface.co/RomainValabregue/siam-model-v04",
        "revision": "e8f482dbae230d2b7276cfd1f9ec5942cb6ab781",
        "size": "20.4 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/nnunet-mlx/blob/v0.12.0/LICENSE). SIAM v4 weights come from the authors’ Hugging Face repository, which publishes no license file or model card. MedMLX downloads them from there and does not redistribute them.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/nnunet-mlx/blob/v0.12.0/LICENSE). See [third-party notices](https://github.com/MedMLX/nnunet-mlx/blob/v0.12.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms.",
        "That Hugging Face repository publishes no `LICENSE` file or model card; weights are fetched from upstream and not redistributed."
      ]
    }
  },
  "mlx-segment-ct": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A CT scan in NIfTI format. The separate CT/MRI version also accepts MRI.",
          "sources": [
            "One CT in NIfTI (`.nii` or `.nii.gz`); CT or MRI with NV-Segment-CTMR"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A map of anatomical structures aligned with the original scan.",
          "sources": [
            "Anatomical labels on the input grid"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "The CT/MRI version cannot be guided by clicking points. Its model files are for noncommercial use.",
        "sources": [
          "| `mlx-segment-ctmr` | [`MedMLX/vista3d-ctmr-mlx`](https://huggingface.co/MedMLX/vista3d-ctmr-mlx) | CT and MRI under noncommercial terms; NVIDIA does not support point segmentation with this checkpoint |"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model": "CT model", "weight": 0, "peak": "3.6 GB", "input": "768×768×101 abdominal CT, all classes"}, {"model": "CT/MRI model", "weight": 1, "peak": "5.2 GB", "input": "576×468×72 abdominal MRI"}],
        "sources": [
          "| `mlx-segment-ct` | 872 MB | 3.6 GB | Apple M1 Max, all classes of AMOS22 `amos_0008` (768×768×101 abdominal CT) |",
          "| `mlx-segment-ctmr` | 872 MB | 5.2 GB | Apple M1 Max, all classes of AMOS22 `amos_0544` (576×468×72 abdominal MRI) |"
        ]
      }
    ],
    "weights": [
      {
        "name": "CT model",
        "url": "https://huggingface.co/MedMLX/vista3d-ct-mlx",
        "revision": "0dae3679a4fcf0ad0948628c5f87e551630e8928",
        "size": "0.9 GB"
      },
      {
        "name": "CT/MRI model",
        "url": "https://huggingface.co/MedMLX/vista3d-ctmr-mlx",
        "revision": "313b1a47a7b27524fbc929951a2cddd8ddc3eb64",
        "size": "0.9 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/mlx-segment-ct/blob/v0.5.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/mlx-segment-ct/blob/v0.5.0/LICENSE). See [third-party notices](https://github.com/MedMLX/mlx-segment-ct/blob/v0.5.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "segresnet-mlx": {
    "version": "0.7.0",
    "rows": [
      [
        "Input",
        {
          "text": "Arterial, venous and excretory CT scans of the kidneys, saved as NIfTI files.",
          "sources": [
            "CT phases in NIfTI, on one voxel grid"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A label map aligned with the original scan, marking renal arteries, veins, ureters, tumors and kidney tissue.",
          "sources": [
            "Renal labels on the input grid",
            "with labels 1 artery, 2 vein, 3 ureter, 4 neoplasm and 5 parenchyma"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "The three scans must already be aligned on one grid.",
        "sources": [
          "finite 3D volumes on one voxel grid"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model": "Contrast-enhanced kidney CT", "weight": 0, "peak": "2.8 GB", "input": "270×160×63 three-phase kidney CT crop"}],
        "sources": [
          "| `segresnet-renal-cect` | 76 MB | 2.8 GB | 270×160×63 three-phase CT crop |"
        ]
      }
    ],
    "weights": [
      {
        "name": "Contrast-enhanced kidney CT",
        "url": "https://huggingface.co/MedMLX/segresnet-renal-cect-mlx",
        "revision": "6b9f350e6bd93e1aa7525189f933b05e9460b1b6",
        "size": "76 MB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/segresnet-mlx/blob/v0.7.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/segresnet-mlx/blob/v0.7.0/LICENSE). See [third-party notices](https://github.com/MedMLX/segresnet-mlx/blob/v0.7.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "unest-mlx": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A contrast-enhanced CT scan saved as a NIfTI file.",
          "sources": [
            "Contrast-enhanced CT · NIfTI"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A map of the kidney cortex, medulla and collecting system, aligned with the original scan.",
          "sources": [
            "Renal labels on the input grid"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Use arterial or portal-venous contrast-enhanced CT. Kidneys were missed in the non-contrast scans tested.",
        "sources": [
          "| Contrast phase | Arterial or portal-venous only; on the non-contrast scans we tried, the kidneys were missed |"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"Kidney model","weight":0,"peak":"4.0 GB","input":"512×512×99 contrast CT"}],
        "sources": [
          "| `unest` | 349 MB | 4.0 GB | 512×512×99 contrast CT |"
        ]
      }
    ],
    "weights": [
      {
        "name": "Kidney model",
        "url": "https://huggingface.co/MedMLX/unest-renal-ct-mlx",
        "revision": "42ac739bc812b7d7c607aca7da55ba9222887c31",
        "size": "0.3 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/unest-mlx/blob/v0.5.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/unest-mlx/blob/v0.5.0/LICENSE). See [third-party notices](https://github.com/MedMLX/unest-mlx/blob/v0.5.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "swin-unetr-mlx": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D abdominal CT scan saved as a NIfTI file.",
          "sources": [
            "One 3D abdominal CT in NIfTI-1 or NIfTI-2, in Hounsfield units"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A map of abdominal organs aligned with the original scan.",
          "sources": [
            "Organ mask on the input grid"
          ]
        }
      ]
    ],
    "limitations": [],
    "measurements": [
      {
        "table": [{"model":"Abdominal organ model","weight":0,"peak":"6.3 GB","input":"768×768×101 abdominal CT"}],
        "sources": [
          "| `swin-unetr` | 253 MB | 6.3 GB | 768×768×101 abdominal CT |"
        ]
      }
    ],
    "weights": [
      {
        "name": "Abdominal organ model",
        "url": "https://huggingface.co/MedMLX/swin-unetr-mlx",
        "revision": "9c14ae8b1a6afe5e136b4edcf2ec1bedb8c7ac36",
        "size": "0.3 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/swin-unetr-mlx/blob/v0.5.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/swin-unetr-mlx/blob/v0.5.0/LICENSE). See [third-party notices](https://github.com/MedMLX/swin-unetr-mlx/blob/v0.5.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "sam3-mlx": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "One 2D image, or one frame of an image folder or video, with a text prompt, a box or a point.",
          "sources": [
            "One 2D image, or one frame of an image folder or video · text, box or point prompt"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "One mask per detected object at the image's size, plus boxes and scores.",
          "sources": [
            "Masks, pixel boxes and scores at the input resolution",
            "Boolean `(N, height, width)`, one mask per detection, at the input image or frame resolution"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Images must be 8-bit. To use a slice from DICOM, NIfTI or a 3D volume, window it and export it to PNG first.",
        "sources": [
          "**Images** must be 8-bit. Window high-depth images before exporting a slice from DICOM, NIfTI or a 3D volume to PNG."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"SAM 3, one image","weight":0,"peak":"4.4 GB","input":"M5 Max, one image at the default 1008-pixel resolution"},{"model":"SAM 3, tracked video","weight":0,"peak":"4.9 GB","input":"M5 Max, two sweeps of a 24-frame CT series at 1008 pixels"}],
        "sources": [
          "| `sam3` | 3.4 GB | 4.4 GB | M5 Max, one image at the default 1008-pixel resolution |",
          "| `sam3`, tracked video | 3.4 GB | 4.9 GB | M5 Max, two sweeps of a 24-frame CT series at 1008 pixels |"
        ]
      }
    ],
    "weights": [
      {
        "name": "SAM 3 image model",
        "url": "https://huggingface.co/mlx-community/sam3-image",
        "revision": "b72a14d8127e17e6f2a3d2e075bbbf4307ba146e",
        "size": "3.4 GB"
      }
    ],
    "terms": {
      "text": "Software and model files: the [SAM License](https://github.com/MedMLX/sam3-mlx/blob/v0.5.0/LICENSE), which allows commercial use but bars military, weapons and trade-controlled uses. Publications must acknowledge SAM.",
      "sources": [
        "royalty-free, including commercial use;",
        "not for military, weapons or other uses barred by trade controls;",
        "publications must acknowledge SAM."
      ]
    }
  },
  "medsam2-mlx": {
    "version": "0.6.0",
    "rows": [
      [
        "Input",
        {
          "text": "A CT volume or slice, a prepared scan stack, or a sequence of JPEG images.",
          "sources": [
            "NIfTI CT volume or slice, `.npz` RECIST stack, or folder of `.jpg`/`.jpeg` frames"
          ]
        }
      ],
      [
        "Your guidance",
        {
          "text": "Draw a box, mark points, or provide an existing mask to identify the region.",
          "sources": [
            "The predictor follows upstream `SAM2VideoPredictorNPZ`: box, point and mask prompts, corrections on tracked frames, multiple objects, forward and reverse propagation, `clear_all_prompts_in_frame`, `remove_object` and `reset_state`."
          ]
        }
      ],
      [
        "Output",
        {
          "text": "Labeled regions in the scan, plus a preview image for a single slice.",
          "sources": [
            "`mask.nii.gz` (role `mask`): uint16 labels with the input's shape, affine and header,\n  plus `preview.png` (role `preview`) for single-slice inputs."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "To track several objects through a scan, place their starting marks on the same slice.",
        "sources": [
          "With propagation, every prompt must be on the same frame."
        ]
      },
      {
        "text": "Where marked objects overlap, the later object takes priority.",
        "sources": [
          "Where objects overlap, the later object wins."
        ]
      },
      {
        "text": "Image sequences are read in grayscale.",
        "sources": [
          "| Frame folder | Follows the upstream demo's video path; frames are read as grayscale, so color frames differ from upstream |"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"CT lesion model","weight":0,"peak":"1.3 GB","input":"One box prompt through 21 slices of a 512×512×147 chest CT"},{"model":"All MedSAM2 models","weight":1,"peak":"—","input":"—"}],
        "sources": [
          "| `medsam2` | 156 MB | 1.3 GB | One box prompt tracked through 21 slices of a 512×512×147 chest CT |"
        ]
      }
    ],
    "weights": [
      {
        "name": "CT lesion model",
        "url": "https://huggingface.co/MedMLX/medsam2-ct-lesion-mlx",
        "revision": "2472bb6339db7391dd38a2a5320be558e6197fb1",
        "size": "0.2 GB"
      },
      {
        "name": "All MedSAM2 models",
        "url": "https://huggingface.co/MedMLX/medsam2-mlx",
        "revision": "9986f1f6c600ab6e99875a931b63bdd67feff2d1",
        "size": "0.8 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/medsam2-mlx/blob/v0.6.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/medsam2-mlx/blob/v0.6.0/LICENSE). See [third-party notices](https://github.com/MedMLX/medsam2-mlx/blob/v0.6.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms; see the [model card](https://huggingface.co/MedMLX/medsam2-mlx)."
      ]
    }
  },
  "nninteractive-mlx": {
    "version": "0.1.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D CT, MRI, PET or microscopy scan in NIfTI format.",
          "sources": [
            "| 3D CT, MRI, PET or microscopy · NIfTI, with point, box, scribble or lasso prompts | Binary mask on the input grid |"
          ]
        }
      ],
      [
        "Your guidance",
        {
          "text": "Click inside the object, draw a box around it on one slice, or scribble or outline it. Each new prompt refines the current mask, and an existing mask can seed the result.",
          "sources": [
            "A scribble or lasso is a NIfTI mask with the image's shape and affine",
            "so each new prompt refines the current mask",
            "| `initial_mask_path` | Optional NIfTI mask with the image's shape and affine; nonzero voxels seed the segmentation |"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A mask of the object on the scan's own grid.",
          "sources": [
            "- **Mask:** uint8, 1 for the object and 0 elsewhere, on the input grid with the input header (affine, qform, sform and units)."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Prompt positions count voxels in the order the file stores them, which can differ from a viewer's numbering.",
        "sources": [
          "- **Coordinates:** prompts index the stored array. A viewer that displays the scan in a standard orientation may number voxels differently, so convert its coordinates first."
        ]
      },
      {
        "text": "The model weights are licensed for non-commercial use only.",
        "sources": [
          "- **Weights license:** the nnInteractive v1.0 weights are CC BY-NC-SA 4.0, for non-commercial use only."
        ]
      }
    ],
    "measurements": [
      {
        "table": [
          {
            "model": "nnInteractive",
            "weight": 0,
            "peak": "6.17 GB",
            "download": "409 MB",
            "input": "One box prompt with 4× AutoZoom on a 512×512×99 abdominal CT"
          }
        ],
        "sources": [
          "| `nninteractive` | 409 MB | 6.17 GB | 512×512×99 abdominal CT, one box prompt with 4× AutoZoom and refinement |"
        ]
      }
    ],
    "weights": [
      {
        "name": "nnInteractive v1.0",
        "url": "https://huggingface.co/MedMLX/nninteractive-mlx",
        "revision": "e6d6188abc2d16faef94dd7ed1afc3bff1e25709",
        "size": "0.4 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/nninteractive-mlx/blob/v0.1.0/LICENSE). The nnInteractive weights are [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), for non-commercial use.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/nninteractive-mlx/blob/v0.1.0/LICENSE).",
        "The nnInteractive v1.0 weights by the DKFZ Division of Medical Image Computing are [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) and limited to non-commercial use."
      ]
    }
  },
  "biomedparse-mlx": {
    "version": "0.4.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D scan or a 2D medical image.",
          "sources": [
            "A volume (`.npy`, upstream `.npz` with `imgs`, `.nii` or `.nii.gz`) or a 2D image (PNG, JPEG, BMP, TIFF or DICOM)"
          ]
        }
      ],
      [
        "Your guidance",
        {
          "text": "Name the structures you want to find in a text prompt.",
          "sources": [
            "One text prompt or a list of them"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A segmentation map marking the requested structures.",
          "sources": [
            "| Volume | `segmentation.npz` (`segs`: uint16 labels on the input grid; `existence`: prompt-by-slice probabilities) and `run.json` (role `metadata`) with the source revision, prompts, settings and `slice_axis`. NIfTI input also gets `segmentation.nii.gz` on the source affine."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Trained for 3D scans; 2D images are also accepted.",
        "sources": [
          "The released checkpoint is trained for 3D modalities, so 2D accuracy is not established"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"BiomedParse v2","weight":0,"peak":"3.9 GB","input":"Four organ prompts on a 768×768×101 abdominal CT"}],
        "sources": [
          "| `biomedparse-v2` | 1.5 GB | 3.9 GB | Four organ prompts on a 768×768×101 abdominal CT |"
        ]
      }
    ],
    "weights": [
      {
        "name": "BiomedParse v2",
        "url": "https://huggingface.co/MedMLX/biomedparse-v2-mlx",
        "revision": "7790b9183b1c708b970820a400016f71ef399310",
        "size": "1.5 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/biomedparse-mlx/blob/v0.4.0/LICENSE). Model files have their own license terms. BiomedParse models are for noncommercial use under CC-BY-NC-SA-4.0.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/biomedparse-mlx/blob/v0.4.0/LICENSE). See [third-party notices](https://github.com/MedMLX/biomedparse-mlx/blob/v0.4.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms. BiomedParse weights are CC-BY-NC-SA-4.0."
      ]
    }
  },
  "totalsegmentator-mlx": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D CT or MRI scan saved as a NIfTI file.",
          "sources": [
            "| 3D CT or MRI · NIfTI | Multilabel mask on the input grid |",
            "One finite 3D CT in NIfTI-1 or NIfTI-2, in Hounsfield units"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "One file marking 117 organs and other body structures, aligned with the original scan.",
          "sources": [
            "Multilabel mask on the input grid",
            "Segment 117 CT structures, 50 MRI structures, and 25 clinical subtasks with TotalSegmentator v2."
          ]
        }
      ],
      [
        "Options",
        {
          "text": "Standard at 1.5 mm, fast at 3 mm, or coarse at 6 mm resolution.",
          "sources": [
            "`standard` (default, five 1.5 mm parts), `fast` (3 mm model, upstream `--fast`) or `coarse` (6 mm model, upstream `--fastest`)"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Supports CT and MRI scans, including the CT and MRI subtasks. License-gated TotalSegmentator tasks are not included.",
        "sources": [
          "Supports the `total` CT task (Dataset291–295, 297, 298 and 300 for body cropping) and all 26 Apache-2.0 MRI and CT subtasks listed above.",
          "License-gated TotalSegmentator tasks and upstream's extra export, statistics and training options are unsupported."
        ]
      },
      {
        "text": "Input and output are NIfTI files. DICOM is not supported.",
        "sources": [
          "One finite 3D CT in NIfTI-1 or NIfTI-2, in Hounsfield units",
          "Input and output are NIfTI."
        ]
      },
      {
        "text": "Organ statistics are not included.",
        "sources": [
          "License-gated TotalSegmentator tasks and upstream's extra export, statistics and training options are unsupported."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"TotalSegmentator","weight":0,"peak":"5.0 GB","input":"Standard mode, 768×768×101 abdominal CT"}],
        "sources": [
          "| `totalsegmentator` | 824 MB | 5.0 GB | Standard mode, 768×768×101 abdominal CT |"
        ]
      }
    ],
    "weights": [
      {
        "name": "TotalSegmentator models",
        "url": "https://huggingface.co/MedMLX/totalsegmentator-mlx",
        "revision": "8efa3f68ebe4dbc43178814a2d4650525e99a255",
        "size": "0.8 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/totalsegmentator-mlx/blob/v0.5.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/totalsegmentator-mlx/blob/v0.5.0/LICENSE). See [third-party notices](https://github.com/MedMLX/totalsegmentator-mlx/blob/v0.5.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "synthseg-mlx": {
    "version": "0.6.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D brain MRI or CT scan saved as a NIfTI file.",
          "sources": [
            "One 3D brain MRI in NIfTI (`.nii` or `.nii.gz`) of any contrast and resolution, or a CT in Hounsfield units with `ct=True`"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "Labeled brain regions, volume measurements and quality checks.",
          "sources": [
            "Brain labels, volumes and QC"
          ]
        }
      ]
    ],
    "limitations": [],
    "measurements": [
      {
        "table": [{"model":"SynthSeg","weight":0,"peak":"7.8 GB","input":"Apple M5 Max, 192×256×256 T1 MRI with cortical parcellation"}],
        "sources": [
          "| `synthseg` | 424 MB | 7.8 GB | Apple M5 Max, 192×256×256 T1 MRI with cortical parcellation |"
        ]
      }
    ],
    "weights": [
      {
        "name": "SynthSeg models",
        "url": "https://huggingface.co/MedMLX/synthseg-mlx",
        "revision": "76d5e02e527b43332068ea84acdba82fbc682bc5",
        "size": "0.4 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/synthseg-mlx/blob/v0.6.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/synthseg-mlx/blob/v0.6.0/LICENSE). See [third-party notices](https://github.com/MedMLX/synthseg-mlx/blob/v0.6.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "flexray-mlx": {
    "version": "0.4.0",
    "rows": [
      [
        "Input",
        {
          "text": "An X-ray image, such as a PNG, TIFF or single DICOM image.",
          "sources": [
            "One radiograph: an image Pillow reads (PNG, TIFF, ...) or a single-frame 2D DICOM"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "Masks marking anatomical structures, plus probability maps.",
          "sources": [
            "Structure masks and probabilities"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Reading an image does not mean the model suits that kind of radiograph. The weights were trained with percentile normalization; other schemes are not validated.",
        "sources": [
          "**Modality:** Accepting a file does not mean the model suits its modality.",
          "**Normalization:** The released weights were trained with percentile normalization; other schemes are not validated."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"FleXray","weight":0,"peak":"1.2 GB","input":"1929×2207 chest radiograph, default single model"}],
        "sources": [
          "| `flexray` | 2.0 GB for all five ensemble members | 1.2 GB | 1929×2207 chest radiograph, default single model |"
        ]
      }
    ],
    "weights": [
      {
        "name": "FleXray model",
        "url": "https://huggingface.co/MedMLX/flexray-mlx",
        "revision": "642fb36846175bc0c1d43fd7d873e377bd72c1d0",
        "size": "2.0 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/flexray-mlx/blob/v0.4.0/LICENSE). Model files have their own license terms. FleXray models are for noncommercial use under CC-BY-NC-4.0.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/flexray-mlx/blob/v0.4.0/LICENSE). See [third-party notices](https://github.com/MedMLX/flexray-mlx/blob/v0.4.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms. FleXray weights are noncommercial (CC-BY-NC-4.0)."
      ]
    }
  },
  "flexible-unet-mlx": {
    "version": "0.4.2",
    "rows": [
      [
        "Input",
        {
          "text": "A color image, such as a JPEG.",
          "sources": [
            "One RGB image Pillow can read; the bundle used JPEG"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A black-and-white image marking tools in white, at the original image size.",
          "sources": [
            "`out/mask.png`, an 8-bit grayscale mask at the original frame size: 255"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Works with 2D images. NIfTI scans are not supported.",
        "sources": [
          "This 2D model reads images, not NIfTI volumes."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"Instrument segmentation model","weight":0,"peak":"0.67 GB","input":"768×576 endoscopy frame"}],
        "sources": [
          "| `flexible-unet` | 46 MB | 0.67 GB | 768×576 endoscopy frame |"
        ]
      }
    ],
    "weights": [
      {
        "name": "Instrument segmentation model",
        "url": "https://huggingface.co/MedMLX/flexible-unet-effnetb2-mlx",
        "revision": "c486b82c59278e1aa0c05619631c15e7ef51c7b9",
        "size": "46 MB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/flexible-unet-mlx/blob/v0.4.2/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/flexible-unet-mlx/blob/v0.4.2/LICENSE). See [third-party notices](https://github.com/MedMLX/flexible-unet-mlx/blob/v0.4.2/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "lung-nodule-mlx": {
    "version": "0.4.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D chest CT scan saved as a NIfTI file.",
          "sources": [
            "One scalar 3D chest CT in NIfTI, in Hounsfield units, with `mm`, `meter` or `micron` spatial units"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "Boxes around possible lung nodules, with a score for each.",
          "sources": [
            "| `detections.json` | `medmlx.detections.v1` candidate boxes (`cccwhd`, class 0 `nodule`) in RAS millimeters with their scores |",
          "| `bundle_detections.json` | The MONAI bundle rows in patient LPS |"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Ordinary CT scans are resampled to the model's image spacing by default. Turning that off requires a scan already on the model grid.",
        "sources": [
          "| `True` (default) | Resamples to the bundle grid first |",
          "| `False` | The bundle's pre-resampled mode: reorients to RAS and scales intensities without resampling."
        ]
      },
      {
        "text": "DICOM scans must be converted to NIfTI before use.",
        "sources": [
          "One scalar 3D chest CT in NIfTI, in Hounsfield units, with `mm`, `meter` or `micron` spatial units",
          "DICOM series are not read."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"Lung nodule model","weight":0,"peak":"5.9 GB","input":"512×512×281 chest CT resampled to the model grid"}],
        "sources": [
          "| `lung-nodule` | 85 MB | 5.9 GB | 512×512×281 chest CT resampled to the model grid |"
        ]
      }
    ],
    "weights": [
      {
        "name": "Lung nodule model",
        "url": "https://huggingface.co/MedMLX/retinanet-lung-nodule-mlx",
        "revision": "58f199295680aa0296f97d7c0a6480b02a47457d",
        "size": "85 MB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/lung-nodule-mlx/blob/v0.4.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/lung-nodule-mlx/blob/v0.4.0/LICENSE). See [third-party notices](https://github.com/MedMLX/lung-nodule-mlx/blob/v0.4.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "mlx-generate-ctmr": {
    "version": "0.9.0",
    "rows": [
      [
        "Input",
        {
          "text": "Start from random noise, or use an anatomy map to guide CT generation.",
          "sources": [
            "Noise, or a CT anatomy mask"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "Synthetic 3D CT or MRI scans.",
          "sources": [
            "Synthetic 3D CT or MRI"
          ]
        }
      ],
      [
        "Options",
        {
          "text": "CT, general MRI or brain MRI.",
          "sources": [
            "`configuration=\"ct\"`, `\"mr\"` or `\"mr-brain\"`"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "General MRI generates T1 only. Use brain MRI for T2, FLAIR, MRA and SWI.",
        "sources": [
          "| `modality` | Unspecified (8) or T1 (9) | T1, T2, FLAIR, MRA and SWI (9, 10, 11, 16, 20) and their skull-stripped variants (29, 30, 31, 33, 32) |"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model": "CT", "weight": 0, "peak": "8.1 GB", "input": "256³ CT from a mask on an M5 Max"}, {"model": "Brain MRI", "weight": 0, "peak": "7.0 GB", "input": "256×256×128"}, {"model": "General MRI", "weight": 0, "peak": "7.5 GB", "input": "128×256×256"}],
        "sources": [
          "| `mlx-generate-ctmr-ct` | 1.9 GB | 8.6 GB | 256³ paired CT and labels, 8.1 GB for CT from a mask on an M5 Max |",
          "| `mlx-generate-ctmr-mr-brain` | 806 MB | 7.0 GB | 256×256×128 MR-Brain, guided batch 2 |",
          "| `mlx-generate-ctmr-mr` | 806 MB | 7.5 GB | 128×256×256 general MR |"
        ]
      }
    ],
    "weights": [
      {
        "name": "CT and MRI models",
        "url": "https://huggingface.co/MedMLX/mlx-generate-ctmr",
        "revision": "ca4e877408ec987879e6f354e536e6d586ffcc25",
        "size": "3.5 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/mlx-generate-ctmr/blob/v0.9.0/LICENSE). Model files have their own license terms. General MRI models have noncommercial terms. The CT license terms need clarification from the publisher.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/mlx-generate-ctmr/blob/v0.9.0/LICENSE). See [third-party notices](https://github.com/MedMLX/mlx-generate-ctmr/blob/v0.9.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms. General-MR weights have noncommercial terms; CT component terms require publisher clarification."
      ]
    }
  },
  "lesiondiffusion-mlx": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A CT scan and a matching mask marking the organ.",
          "sources": [
            "CT + aligned binary organ mask"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A CT scan with a synthetic lesion, plus masks marking the lesion and organ.",
          "sources": [
            "**Outputs:** `synthetic_ct.nii.gz` (float32 HU), `lesion_mask.nii.gz` and `organ_mask.nii.gz` (uint8) on the standardized grid."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "The CT and organ mask must line up. Scans with tilted or skewed image grids are not supported.",
        "sources": [
          "The CT and masks must be finite, axis-aligned grids that match after they are reoriented and resampled to RAS 1 mm; oblique or sheared grids are refused."
        ]
      },
      {
        "text": "By default the whole CT is reconstructed with HU clipped to [-1000, 1000], and values away from the lesion shift by an amount that depends on the volume. Set `output_region` to `lesion` to keep the rest of the scan unchanged.",
        "sources": [
          "The decoder reconstructs the whole CT at HU clipped to [-1000, 1000]",
          "values elsewhere shift from the input by an amount that depends on the volume.",
          "voxels outside that region keep the input's values, including those outside [-1000, 1000] HU."
        ]
      },
    ],
    "measurements": [
      {
        "table": [{"model":"LesionDiffusion, default mode","weight":0,"peak":"5.36 GB","input":"160×160×128 crop at 1 mm, 200 generation steps"},{"model":"LesionDiffusion, source mode","weight":0,"peak":"3.09 GB","input":"160×160×128 crop at 1 mm, 200 generation steps"}],
        "sources": [
          "| `lesiondiffusion`, conditioned mode (default) | 1.7 GB | 5.36 GB | M5 Max, 160×160×128, 1 mm RAS crop, 200 diffusion steps |",
          "| `lesiondiffusion`, source mode | 1.7 GB | 3.09 GB | M5 Max, 160×160×128, 1 mm RAS crop, 200 diffusion steps |"
        ]
      },
    ],
    "weights": [
      {
        "name": "LesionDiffusion model",
        "url": "https://huggingface.co/MedMLX/lesiondiffusion-mlx",
        "revision": "2c57fbc39001321ed375ffbbaf19877f36105f16",
        "size": "1.7 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/lesiondiffusion-mlx/blob/v0.5.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/lesiondiffusion-mlx/blob/v0.5.0/LICENSE). See [third-party notices](https://github.com/MedMLX/lesiondiffusion-mlx/blob/v0.5.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "med-vlm-mlx": {
    "version": "0.6.0",
    "rows": [
      [
        "Input",
        {
          "text": "An image and a written question or instruction.",
          "sources": [
            "Image + text prompt"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "A written response or a MedGemma 2 function call.",
          "sources": [
            "Generated text or a MedGemma 2 function call"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "MedGemma 2 tool requests use non-streaming chat completions.",
        "sources": [
          "Tool requests use non-streaming\nchat completions."
        ]
      },
    ],
    "measurements": [
      {
        "table": [{"model": "MedGemma 2 E4B", "weight": 0, "peak": "6.6 GB", "input": "M5 Max, 671×768 chest radiograph, up to 32 new tokens"}, {"model": "MedGemma 2 26B-A4B", "weight": 1, "peak": "16.9 GB", "input": "M5 Max, 671×768 chest radiograph, up to 32 new tokens"}, {"model": "MedGemma 1.5 4B", "weight": 2, "peak": "4.5 GB", "input": "1929×2207 chest radiograph, 256 new tokens"}, {"model": "MedGemma 4B", "weight": 3, "peak": "4.1 GB", "input": "1929×2207 chest radiograph, 256 new tokens"}, {"model": "MedGemma 27B", "weight": 4, "peak": "18.0 GB", "input": "1929×2207 chest radiograph, 256 new tokens"}],
        "sources": [
          "| MedGemma 2 E4B | 5.1 GB | 6.6 GB | M5 Max, 671×768 chest radiograph, up to 32 new tokens |",
          "| MedGemma 2 26B-A4B | 15.3 GB | 16.9 GB | M5 Max, same input and token limit |",
          "| MedGemma 1.5 4B | 3.4 GB | 4.5 GB | 1929×2207 chest radiograph, 256 new tokens |",
          "| MedGemma 4B | 3.0 GB | 4.1 GB | 1929×2207 chest radiograph, 256 new tokens |",
          "| MedGemma 27B | 16.9 GB | 18.0 GB | 1929×2207 chest radiograph, 256 new tokens |"
        ]
      }
    ],
    "weights": [
      {
        "name": "MedGemma 2 E4B",
        "url": "https://huggingface.co/Xylolabs/medgemma-2-E4B-it-MLX-4bit",
        "revision": "6634632d06be309b9eeb26f85eb953cd475e97fc",
        "size": "5.2 GB"
      },
      {
        "name": "MedGemma 2 26B-A4B",
        "url": "https://huggingface.co/Xylolabs/medgemma-2-26B-A4B-it-MLX-4bit",
        "revision": "f2d75e42a340c20e18e514df6bf127be19fd5a46",
        "size": "15.4 GB"
      },
      {
        "name": "MedGemma 1.5 4B",
        "url": "https://huggingface.co/mlx-community/medgemma-1.5-4b-it-4bit",
        "revision": "762746b7a72b0b68dd8fa3f9aea5dc3980674d23",
        "size": "3.4 GB"
      },
      {
        "name": "MedGemma 4B",
        "url": "https://huggingface.co/mlx-community/medgemma-4b-it-4bit",
        "revision": "db10be5ae6bd569e2063c3c74b9b9dfbcbedcad3",
        "size": "3.0 GB"
      },
      {
        "name": "MedGemma 27B",
        "url": "https://huggingface.co/mlx-community/medgemma-27b-it-4bit",
        "revision": "f57d2d648d28950b1bc7abd6e1b7b06aff0e183a",
        "size": "16.9 GB"
      }
    ],
    "terms": {
      "text": "Software: MIT, with Apache-2.0 adaptations. Model use is covered by the [Health AI Developer Foundations terms](https://developers.google.com/health-ai-developer-foundations/terms).",
      "sources": [
        "MIT, with Apache-2.0 adaptations. See [LICENSE](https://github.com/MedMLX/med-vlm-mlx/blob/v0.6.0/LICENSE) and [third-party notices](https://github.com/MedMLX/med-vlm-mlx/blob/v0.6.0/THIRD_PARTY_NOTICES.md). MedGemma weights are subject to the [Health AI Developer Foundations terms](https://developers.google.com/health-ai-developer-foundations/terms)."
      ]
    }
  },
  "biomedclip-mlx": {
    "version": "0.1.0",
    "rows": [
      [
        "Input",
        {
          "text": "One or more 2D images, such as radiographs, photographs or exported scan slices, and short text descriptions.",
          "sources": [
            "| 2D images · PNG, JPEG or TIFF, and text descriptions | Image and text embeddings, and each description's probability per image |"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "The probability of each description for each image, plus numerical image and text embeddings for search or further analysis.",
          "sources": [
            "| 2D images · PNG, JPEG or TIFF, and text descriptions | Image and text embeddings, and each description's probability per image |",
            "`summary.json` and `details[\"predictions\"]` list each image's top description, its probability and the probability of every description."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "For research use. Microsoft advises against clinical deployment.",
        "sources": [
          "- **Research use:** Microsoft releases BiomedCLIP for research; its model card advises against clinical deployment."
        ]
      },
      {
        "text": "Images must be 2D and 8-bit, so convert CT or MRI slices and 16-bit radiographs first.",
        "sources": [
          "- **Images:** 2D and 8-bit. Window CT or MRI slices and convert 16-bit radiographs to 8-bit before passing them."
        ]
      },
      {
        "text": "Probabilities compare only the descriptions you supply.",
        "sources": [
          "- **Scores:** probabilities are relative to the descriptions passed. An image that matches none of them still gives one a high probability."
        ]
      }
    ],
    "measurements": [
      {
        "table": [
          {
            "model": "BiomedCLIP",
            "weight": 0,
            "peak": "1.26 GB",
            "download": "784 MB",
            "input": "One 224×224 image and five text prompts"
          }
        ],
        "sources": [
          "| `biomedclip` | 784 MB | 1.26 GB | One 224×224 image and five text prompts |"
        ]
      }
    ],
    "weights": [
      {
        "name": "BiomedCLIP",
        "url": "https://huggingface.co/MedMLX/biomedclip-mlx",
        "revision": "4a7223bd9919964b92293152ffb939454bcb0fe2",
        "size": "0.8 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/biomedclip-mlx/blob/v0.1.0/LICENSE). Microsoft’s BiomedCLIP weights use the MIT license.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/biomedclip-mlx/blob/v0.1.0/LICENSE).",
        "The BiomedCLIP weights by Microsoft Research are MIT-licensed."
      ]
    }
  },
  "unigradicon-mlx": {
    "version": "0.1.0",
    "rows": [
      [
        "Input",
        {
          "text": "Two 3D CT or MRI scans in NIfTI format: one to move and one to match, plus optional labels for the first.",
          "sources": [
            "| Moving and fixed 3D CT or MRI · NIfTI, with an optional moving label map | Registered image, displacement field and registered labels on the fixed grid |"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "The first scan aligned to the second, the deformation that aligns it, and its labels carried along.",
          "sources": [
            "| Moving and fixed 3D CT or MRI · NIfTI, with an optional moving label map | Registered image, displacement field and registered labels on the fixed grid |"
          ]
        }
      ],
      [
        "Models",
        {
          "text": "uniGradICON registers CT to CT or MRI to MRI; multiGradICON also registers CT to MRI.",
          "sources": [
            "For CT to MRI, use multiGradICON. `run_multigradicon` takes the same arguments:"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Each pair is registered in one pass of the network, without the per-pair refinement the original software runs by default.",
        "sources": [
          "- **Instance optimization:** upstream refines each pair with 50 iterations by default (`--io_iterations 50`). This runtime returns the network prediction, which matches upstream `unigradicon-register --io_iterations None`."
        ]
      }
    ],
    "measurements": [
      {
        "table": [
          {
            "model": "uniGradICON",
            "weight": 0,
            "peak": "3.95 GB",
            "download": "283 MB",
            "input": "512×512×109 CT to 512×512×99 CT"
          },
          {
            "model": "multiGradICON",
            "weight": 0,
            "peak": "3.95 GB",
            "download": "283 MB",
            "input": "512×512×109 CT to 512×512×99 CT"
          }
        ],
        "sources": [
          "| `unigradicon` | 283 MB | 3.95 GB | 512×512×109 CT to 512×512×99 CT |",
          "| `multigradicon` | 283 MB | 3.95 GB | 512×512×109 CT to 512×512×99 CT |"
        ]
      }
    ],
    "weights": [
      {
        "name": "uniGradICON and multiGradICON",
        "url": "https://huggingface.co/MedMLX/unigradicon-mlx",
        "revision": "d34d3c86e96ac1f2def6d3abce541fbb96f5a53a",
        "size": "0.6 GB"
      }
    ],
    "terms": {
      "text": "Software and weights: [Apache-2.0](https://github.com/MedMLX/unigradicon-mlx/blob/v0.1.0/LICENSE).",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/unigradicon-mlx/blob/v0.1.0/LICENSE).",
        "The uniGradICON and multiGradICON weights by the University of North Carolina at Chapel Hill are Apache-2.0."
      ]
    }
  },
  "merlin-mlx": {
    "version": "0.2.1",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D CT in NIfTI with a JSON file documenting Hounsfield units, or a prepared NumPy tensor. The text encoder accepts reports or prompts.",
          "sources": [
            "| 3D CT in NIfTI with CT and HU metadata, or a prepared NumPy tensor | `merlin`: a 2,048-value vector per scan, four optional spatial feature grids and a probability for each of 1,692 phenotypes. `merlin-five-year`: the probability that each of six chronic diseases is diagnosed within five years. `merlin-report`: a findings section for each of 13 organ systems. |",
            "| Report text, findings or prompts, with optional `merlin` features | `merlin-text`: a 512-value embedding per text and, given features, the cosine similarity of each scan and text |",
            "| `metadata_path` | Required for NIfTI only. Supply a JSON file with `Modality` set to `CT` and `IntensityUnits` set to `HU`. Include `SpatialUnits` set to `mm` if the header omits units. |"
          ]
        }
      ],
      [
        "CT features",
        {
          "text": "`merlin` returns a 2,048-value vector, four optional feature grids and 1,692 phenotype probabilities per scan.",
          "sources": [
            "| 3D CT in NIfTI with CT and HU metadata, or a prepared NumPy tensor | `merlin`: a 2,048-value vector per scan, four optional spatial feature grids and a probability for each of 1,692 phenotypes. `merlin-five-year`: the probability that each of six chronic diseases is diagnosed within five years. `merlin-report`: a findings section for each of 13 organ systems. |"
          ]
        }
      ],
      [
        "Five-year risk",
        {
          "text": "`merlin-five-year` estimates the probability of a diagnosis within five years for each of six chronic diseases.",
          "sources": [
            "| 3D CT in NIfTI with CT and HU metadata, or a prepared NumPy tensor | `merlin`: a 2,048-value vector per scan, four optional spatial feature grids and a probability for each of 1,692 phenotypes. `merlin-five-year`: the probability that each of six chronic diseases is diagnosed within five years. `merlin-report`: a findings section for each of 13 organ systems. |"
          ]
        }
      ],
      [
        "Text",
        {
          "text": "`merlin-text` returns a 512-value vector per text. With CT features, it also scores the similarity between each scan and text.",
          "sources": [
            "| Report text, findings or prompts, with optional `merlin` features | `merlin-text`: a 512-value embedding per text and, given features, the cosine similarity of each scan and text |"
          ]
        }
      ],
      [
        "Reports",
        {
          "text": "`merlin-report` drafts findings for up to 13 organ systems on abdominal CT.",
          "sources": [
            "| 3D CT in NIfTI with CT and HU metadata, or a prepared NumPy tensor | `merlin`: a 2,048-value vector per scan, four optional spatial feature grids and a probability for each of 1,692 phenotypes. `merlin-five-year`: the probability that each of six chronic diseases is diagnosed within five years. `merlin-report`: a findings section for each of 13 organ systems. |",
            "`merlin-report` drafts the findings of an abdominal CT report. Merlin's image encoder turns the scan into image tokens, and RadLLaMA, a 7-billion-parameter radiology language model fine-tuned with Merlin, writes one section per organ system. [Its weights](https://huggingface.co/MedMLX/merlin-report) download on first use.",
            "`organ_systems` picks sections, in order, from lower thorax, liver, gallbladder, spleen, pancreas, adrenal glands, kidneys, bowel, peritoneum, pelvic, circulatory, lymph nodes and musculoskeletal; all 13 by default. `report.txt` holds one line per section. `report.json` adds each section's token count and why it stopped. Decoding follows Stanford's demo: greedy, with repetition penalty 1.2 and at most 128 new tokens per section. `merlin_mlx.report.load_model()` keeps the generator loaded across calls."
          ]
        }
      ],
      [
        "Cohorts",
        {
          "text": "Reuse the encoder across scans. The pooled vector takes about 8 KB per scan and the phenotype CSV about 90 KB.",
          "sources": [
            "Use one encoder for sequential scans. Give each scan its own output directory. For a standard volume, `\"pooled\"` writes about 8 KB of features per case. The full archive takes 341 MB. Each `phenotypes.csv` takes about 90 KB."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Draft findings may cite image numbers that do not correspond to your scan.",
        "sources": [
          "- **Draft text** — Sections follow the style of Merlin's lowercase training reports, including image references such as \"(3/90)\" that do not point into your scan."
        ]
      },
      {
        "text": "Each five-year estimate applies to patients without that diagnosis at the time of the scan.",
        "sources": [
          "- **Intended patients** — Merlin learned each disease from patients without that diagnosis when the scan was acquired. A probability applies to a patient not yet diagnosed with that disease."
        ]
      },
      {
        "text": "For a given scan, higher similarity scores indicate a closer match to the text.",
        "sources": [
          "- **Similarity** — Higher values mean closer agreement in Merlin's learned space. Compare the texts scored against one scan; a single value is not a probability."
        ]
      },
      {
        "text": "The feature grids have no patient-space mapping.",
        "sources": [
          "- The four grids have no patient-space mapping. Their values describe learned features."
        ]
      }
    ],
    "measurements": [
      {
        "table": [
          {
            "model": "Merlin",
            "weight": 0,
            "peak": "1.9 GB",
            "download": "484 MB",
            "input": "One 224×224×160 CT per case with a shared encoder on an M5 Max"
          },
          {
            "model": "Merlin five-year risk",
            "weight": 1,
            "peak": "1.9 GB",
            "download": "470 MB",
            "input": "One 224×224×160 CT per case with a shared encoder on an M5 Max"
          },
          {
            "model": "Merlin text encoder",
            "weight": 2,
            "peak": "0.7 GB",
            "download": "514 MB",
            "input": "Eight reports and prompts of up to 1,024 tokens scored against one CT on an M5 Max"
          },
          {
            "model": "Merlin report generation",
            "weight": 3,
            "peak": "16.0 GB",
            "download": "14.2 GB",
            "input": "All 13 sections for one 224×224×160 CT on an M5 Max"
          }
        ],
        "sources": [
          "| `merlin` | 484 MB | 1.9 GB | One 224×224×160 CT per case with a shared encoder on an M5 Max |",
          "| `merlin-five-year` | 470 MB | 1.9 GB | One 224×224×160 CT per case with a shared encoder on an M5 Max |",
          "| `merlin-text` | 514 MB | 0.7 GB | Eight reports and prompts of up to 1,024 tokens scored against one CT on an M5 Max |",
          "| `merlin-report` | 14.2 GB | 16.0 GB | All 13 sections for one 224×224×160 CT on an M5 Max |"
        ]
      }
    ],
    "weights": [
      {
        "name": "Merlin image encoder",
        "url": "https://huggingface.co/MedMLX/merlin",
        "revision": "d2fbc0daf032abf4bfabeef974ddf0459b67a029",
        "size": "0.5 GB"
      },
      {
        "name": "Merlin five-year risk",
        "url": "https://huggingface.co/MedMLX/merlin-five-year",
        "revision": "bc898552d15624941ee85c9d974ae724cde58b3a",
        "size": "0.5 GB"
      },
      {
        "name": "Merlin text encoder",
        "url": "https://huggingface.co/MedMLX/merlin-text",
        "revision": "421b4b200da009eb65ae9bb0a9cf63d953fdc253",
        "size": "0.5 GB"
      },
      {
        "name": "Merlin report generation",
        "url": "https://huggingface.co/MedMLX/merlin-report",
        "revision": "d3573de2bdb1f566b04b78d2c9c73d61a5e892dc",
        "size": "14.2 GB"
      }
    ],
    "terms": {
      "text": "New code uses the [Apache License 2.0](https://github.com/MedMLX/merlin-mlx/blob/v0.2.1/LICENSE). Stanford’s encoders and weights use the [MIT license](https://github.com/MedMLX/merlin-mlx/blob/v0.2.1/UPSTREAM_LICENSE). The report decoder follows the [Llama 2 Community License](https://ai.meta.com/llama/license/).",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/merlin-mlx/blob/main/LICENSE) for new code. Stanford’s encoders and weights retain their [MIT license](https://github.com/MedMLX/merlin-mlx/blob/main/UPSTREAM_LICENSE). The `merlin-report` decoder derives from Llama 2 and follows the [Llama 2 Community License](https://ai.meta.com/llama/license/). See [third-party notices](https://github.com/MedMLX/merlin-mlx/blob/main/THIRD_PARTY_NOTICES.md)."
      ]
    }
  },
  "radimagenet-mlx": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 2D image.",
          "sources": [
            "One Pillow-readable 2D image; a multi-frame file uses its first frame"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "Numerical descriptions of the image and its regions for further analysis.",
          "sources": [
            "Pooled and spatial features"
          ]
        }
      ],
      [
        "Models",
        {
          "text": "ResNet50, DenseNet121, InceptionV3 and InceptionResNetV2.",
          "sources": [
            "Each backbone has its own model ID: `radimagenet-resnet50`, `radimagenet-densenet121`, `radimagenet-inceptionv3` and `radimagenet-inceptionresnetv2`."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "The supplied models extract image features; they do not assign diagnostic labels.",
        "sources": [
          "The published bundle contains four encoders without classification heads. Classifier predictions require a checkpoint that includes a classifier."
        ]
      },
      {
        "text": "For files containing several frames, only the first frame is used.",
        "sources": [
          "One Pillow-readable 2D image; a multi-frame file uses its first frame"
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"DenseNet121","weight":0,"peak":"0.11 GB","input":"1929×2207 chest radiograph","download":"28 MB"},{"model":"InceptionV3","weight":0,"peak":"0.18 GB","input":"1929×2207 chest radiograph","download":"87 MB"},{"model":"ResNet50","weight":0,"peak":"0.19 GB","input":"1929×2207 chest radiograph","download":"94 MB"},{"model":"InceptionResNetV2","weight":0,"peak":"0.44 GB","input":"1929×2207 chest radiograph","download":"218 MB"}],
        "sources": [
          "| `radimagenet-densenet121` | DenseNet121 | 28 MB | 0.11 GB |",
          "| `radimagenet-inceptionv3` | InceptionV3 | 87 MB | 0.18 GB |",
          "| `radimagenet-resnet50` | ResNet50 | 94 MB | 0.19 GB |",
          "| `radimagenet-inceptionresnetv2` | InceptionResNetV2 | 218 MB | 0.44 GB |",
          "Peak memory is for a 1929×2207 chest radiograph."
        ]
      }
    ],
    "weights": [
      {
        "name": "RadImageNet models",
        "url": "https://huggingface.co/MedMLX/radimagenet-mlx",
        "revision": "9a8cb273484ff626dc74f10f132b883f42ab5e24",
        "size": "0.4 GB"
      }
    ],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/radimagenet-mlx/blob/v0.5.0/LICENSE). Model files have their own license terms.",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/radimagenet-mlx/blob/v0.5.0/LICENSE). See [third-party notices](https://github.com/MedMLX/radimagenet-mlx/blob/v0.5.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms."
      ]
    }
  },
  "mlxradiomics": {
    "version": "1.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 2D or 3D image in NIfTI or NRRD format, with a label mask on the same grid marking the region to measure.",
          "sources": [
            "| 2D or 3D image and an integer mask on the same grid | Feature values per region or lesion, or one NIfTI map per selected feature |",
            "| Task | NumPy arrays | NIfTI or NRRD files | Result |"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "Up to 200 intensity, texture and shape measurements as JSON and CSV, or one map per intensity or texture feature.",
          "sources": [
            "Choose from 200 features, including shape measurements.",
            "| Region (default) | `features.json` and `features.csv` |",
            "| `voxel=True` | `features.json` and float32 NIfTI maps under `maps/`, zero outside the region |"
          ]
        }
      ],
      [
        "Model download",
        {
          "text": "No model files need to be downloaded.",
          "sources": [
            "No model weights are required."
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Shape, local intensity and moment invariants are measured over the whole region, without maps. Local intensity and moment invariants need a 3D image.",
        "sources": [
          "Shape, local intensity and moment invariants describe whole regions. Local intensity and moment invariants require 3D input."
        ]
      },
      {
        "text": "Undefined measurements are reported as NaN.",
        "sources": [
          "Undefined values are NaN and overflow yields infinity."
        ]
      }
    ],
    "measurements": [],
    "weights": [],
    "terms": {
      "text": "Software: [Apache-2.0](https://github.com/MedMLX/mlx-radiomics/blob/v1.5.0/LICENSE).",
      "sources": [
        "[Apache-2.0](https://github.com/MedMLX/mlx-radiomics/blob/v1.5.0/LICENSE). The [third-party notices](https://github.com/MedMLX/mlx-radiomics/blob/v1.5.0/THIRD_PARTY_NOTICES.md) include CC BY 4.0 attribution"
      ]
    }
  },
  "musclemap-mlx": {
    "version": "0.5.0",
    "rows": [
      [
        "Input",
        {
          "text": "A 3D MRI or CT scan saved as a NIfTI file.",
          "sources": [
            "One finite 3D MRI or CT in `.nii` or `.nii.gz`; the model is contrast-agnostic"
          ]
        }
      ],
      [
        "Output",
        {
          "text": "One file marking 113 muscle and bone structures, aligned with the original scan.",
          "sources": [
            "113-label muscle and bone mask on the input grid"
          ]
        }
      ]
    ],
    "limitations": [
      {
        "text": "Accuracy against manual segmentations was not measured.",
        "sources": [
          "Accuracy against manual segmentations was not measured."
        ]
      },
      {
        "text": "4D images are not supported.",
        "sources": [
          "4D images are rejected."
        ]
      },
      {
        "text": "Each slice chunk is normalized independently, so changing chunk size can change the mask.",
        "sources": [
          "each chunk is normalized independently, as upstream, so changing `chunk_size` can change the mask."
        ]
      }
    ],
    "measurements": [
      {
        "table": [{"model":"MuscleMap","weight":0,"peak":"2.4 GB","input":"543×543×567 whole-body CT, 1.5 mm"}],
        "sources": [
          "| `musclemap` | 105 MB | 2.4 GB | 543×543×567 whole-body CT, 1.5 mm |"
        ]
      }
    ],
    "weights": [
      {
        "name": "MuscleMap v1.4",
        "url": "https://huggingface.co/MedMLX/musclemap-mlx",
        "revision": "a798b3073e3b2c449987c13aa193626aaacc3092",
        "size": "0.1 GB"
      }
    ],
    "terms": {
      "text": "Software: [MIT](https://github.com/MedMLX/musclemap-mlx/blob/v0.5.0/LICENSE). Model weights: MIT (Zenodo record 21929873).",
      "sources": [
        "[MIT](https://github.com/MedMLX/musclemap-mlx/blob/v0.5.0/LICENSE). See [upstream license](https://github.com/MedMLX/musclemap-mlx/blob/v0.5.0/UPSTREAM_LICENSE) and [third-party notices](https://github.com/MedMLX/musclemap-mlx/blob/v0.5.0/THIRD_PARTY_NOTICES.md). Model weights retain their publisher terms ([Zenodo record 21929873](https://zenodo.org/records/21929873), MIT)."
      ]
    }
  }
};
