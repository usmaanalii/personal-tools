alter table public.prototype_study_questions
  add constraint study_question_visual_blocks check (
    (capture_details -> 'blocks') is null or extensions.jsonb_matches_schema(
      $schema$
      {
        "$defs": {
          "text": { "type": "string", "minLength": 1, "maxLength": 16000 },
          "lines": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/text" } }
        },
        "type": "array",
        "items": {
          "type": "object",
          "required": ["kind"],
          "properties": {
            "label": { "$ref": "#/$defs/text" },
            "text": { "$ref": "#/$defs/text" },
            "steps": { "$ref": "#/$defs/lines" },
            "columns": { "$ref": "#/$defs/lines" },
            "rows": {
              "type": "array", "minItems": 1,
              "items": { "type": "array", "items": { "type": "string", "maxLength": 16000 } }
            },
            "shape": { "enum": ["circle", "square", "triangle"] },
            "points": {
              "type": "array", "minItems": 1,
              "items": {
                "type": "object",
                "required": ["label", "value"],
                "properties": { "label": { "$ref": "#/$defs/text" }, "value": { "type": "number" } }
              }
            },
            "description": { "$ref": "#/$defs/text" },
            "reference": {
              "type": "string", "format": "uri", "maxLength": 2048,
              "pattern": "^https?://[^\\s/@?#\\\\]+([/?#]|$)"
            },
            "attachment": {
              "type": "string", "maxLength": 349554,
              "pattern": "^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$"
            }
          },
          "oneOf": [
            { "properties": { "kind": { "const": "table" } }, "required": ["label", "columns", "rows"] },
            { "properties": { "kind": { "const": "diagram" } }, "required": ["label", "steps"] },
            { "properties": { "kind": { "const": "shape" } }, "required": ["label", "shape"] },
            { "properties": { "kind": { "const": "chart" } }, "required": ["label", "points"] },
            { "properties": { "kind": { "const": "image" } }, "required": ["label", "description"] },
            { "properties": { "kind": { "const": "text" } }, "required": ["text"] }
          ]
        }
      }
      $schema$::json,
      capture_details -> 'blocks'
    )
  );
