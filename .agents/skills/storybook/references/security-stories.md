# Security Demonstration Stories

Read when creating stories to demonstrate XSS protection, input sanitization, or other security features.

## Critical Anti-Pattern: Bypassing Sanitization

When creating stories to demonstrate XSS protection or input sanitization, **always use the actual component** - never bypass its security layer with `dangerouslySetInnerHTML`.

```typescript
// ❌ DANGEROUS - Bypasses component's sanitization
export const MaliciousInputHandling: Story = {
  render: () => {
    const maliciousHTML = '<script>alert("XSS")</script>';
    
    return (
      <div>
        <p>Sanitized Output:</p>
        {/* This executes the XSS! */}
        <div dangerouslySetInnerHTML={{ __html: maliciousHTML }} />
      </div>
    );
  },
};
```

**What happens:** The malicious script executes (alert popups appear), defeating the entire purpose of the security demonstration.

**Why this is wrong:**

- Security demos must actually go through the security layer
- Using `dangerouslySetInnerHTML` bypasses React's escaping AND your component's sanitization
- Viewers see XSS executing, not protection working
- Could expose actual vulnerabilities if malicious content is tested in production Storybook

## Correct Pattern: Use the Component

```typescript
// ✅ CORRECT - Uses component's sanitization
export const MaliciousInputHandling: Story = {
  render: () => {
    const testCases = [
      {
        label: "Script Tag Injection",
        html: '<script>alert("XSS")</script>Normal text',
        expectedBehavior: "Script tags removed, safe text remains",
      },
      // ... more test cases
    ];
    
    return (
      <div>
        {testCases.map((testCase) => {
          const [value, setValue] = useState(testCase.html);
          
          return (
            <div key={testCase.label}>
              <h3>{testCase.label}</h3>
              <p>Input: <code>{testCase.html}</code></p>
              <p>Sanitized Output:</p>
              {/* Component sanitizes the malicious input */}
              <RichTextEditor value={value} onChange={setValue} />
            </div>
          );
        })}
      </div>
    );
  },
};
```

**Why this works:**

- Malicious HTML passes through the component's actual sanitization flow
- Demonstrates real protection mechanisms
- No XSS execution occurs
- Accurately represents production behavior

**This applies to any component with input sanitization:**

- Rich text editors
- Markdown renderers
- Comment systems
- User-generated content displays
