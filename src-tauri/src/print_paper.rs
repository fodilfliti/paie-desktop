//! Paper size / orientation from report HTML `@page { size: … }` (pageGeometry).
//!
//! Single source for silent Print + PrintToPdf so every report keeps the same form
//! as manual print:
//! - `A3 landscape` / `A4 landscape` → landscape flag + wide dimensions
//! - `A4 portrait` → portrait
//! - `377.8mm 279.4mm` (US Std Fanfold 14⅞×11 / LQ-2080) → **portrait flag** with width > height
//!   (Windows form is Portrait; Landscape would rotate the data in the driver)

const MM_PER_IN: f64 = 25.4;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PaperSpec {
    pub width_in: f64,
    pub height_in: f64,
    pub landscape: bool,
}

fn mm(w: f64, h: f64, landscape: bool) -> PaperSpec {
    PaperSpec {
        width_in: w / MM_PER_IN,
        height_in: h / MM_PER_IN,
        landscape,
    }
}

fn parse_mm(token: &str) -> Option<f64> {
    let t = token.trim().trim_end_matches(';');
    let n = t.strip_suffix("mm")?;
    n.trim().parse::<f64>().ok().filter(|v| *v > 0.0)
}

/// Value of the first `size:` declaration inside an `@page` rule.
fn page_size_value(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let at = lower.find("@page")?;
    let rest = &lower[at..];
    let end = rest.find('}').unwrap_or(rest.len());
    let block = &rest[..end];
    let s = block.find("size:")?;
    let after = &block[s + "size:".len()..];
    let val_end = after.find(';').unwrap_or(after.len());
    Some(after[..val_end].trim().to_string())
}

pub fn paper_from_html(html: &str) -> PaperSpec {
    let default = mm(210.0, 297.0, false);
    let Some(val) = page_size_value(html) else {
        return default;
    };
    let tokens: Vec<&str> = val.split_whitespace().collect();
    let landscape_kw = tokens.iter().any(|t| *t == "landscape");

    // Custom `Wmm Hmm` (mandat 320×320, continuous 381×279.4).
    let mms: Vec<f64> = tokens.iter().filter_map(|t| parse_mm(t)).collect();
    if mms.len() >= 2 {
        return mm(mms[0], mms[1], landscape_kw);
    }
    if mms.len() == 1 {
        return mm(mms[0], mms[0], landscape_kw);
    }

    let (short, long) = if tokens.iter().any(|t| *t == "a3") {
        (297.0, 420.0)
    } else if tokens.iter().any(|t| *t == "a4") {
        (210.0, 297.0)
    } else {
        return default;
    };
    if landscape_kw {
        mm(long, short, true)
    } else {
        mm(short, long, false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn near(a: f64, b: f64) -> bool {
        (a - b).abs() < 0.01
    }

    #[test]
    fn a3_landscape() {
        let p = paper_from_html("<style>@page {\n  size: A3 landscape;\n  margin: 10mm;\n}</style>");
        assert!(p.landscape);
        assert!(near(p.width_in, 420.0 / 25.4));
        assert!(near(p.height_in, 297.0 / 25.4));
    }

    #[test]
    fn a4_landscape_and_portrait() {
        let l = paper_from_html("@page { size: A4 landscape; }");
        assert!(l.landscape && near(l.width_in, 297.0 / 25.4));
        let p = paper_from_html("@page { size: A4 portrait; }");
        assert!(!p.landscape && near(p.width_in, 210.0 / 25.4));
    }

    #[test]
    fn continuous_is_wide_portrait() {
        let p = paper_from_html("@page { size: 377.8mm 279.4mm; margin: 10mm; }");
        assert!(!p.landscape);
        assert!(near(p.width_in, 14.875));
        assert!(near(p.height_in, 11.0));
    }

    #[test]
    fn mandat_320() {
        let p = paper_from_html("@page { size: 320mm 320mm; }");
        assert!(!p.landscape && near(p.width_in, 320.0 / 25.4));
    }

    #[test]
    fn default_a4_portrait() {
        let p = paper_from_html("<html></html>");
        assert!(!p.landscape && near(p.height_in, 297.0 / 25.4));
    }
}
