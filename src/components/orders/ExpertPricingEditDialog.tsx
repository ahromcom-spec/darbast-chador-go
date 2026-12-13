import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Calculator, Plus, Trash2, CalendarDays, Image as ImageIcon, Loader2, Save, MapPin, Edit, Ruler } from 'lucide-react';
import { PersianDatePicker } from '@/components/ui/persian-date-picker';
import { OrderMediaSection } from './OrderMediaSection';
import { parseOrderNotes } from './OrderDetailsView';
import { LocationMapModal } from '@/components/locations/LocationMapModal';
import { Select, SelectContent, SelectItem as SelectOption, SelectTrigger, SelectValue } from '@/components/ui/select';
import { parseLocalizedNumber } from '@/lib/numberParsing';

const EXPERT_RENTAL_ITEMS: Record<string, { label: string }> = {
  cross_screw: { label: 'پیچ تنظیم صلیبی یک متری' },
  bowl_screw: { label: 'پیچ تنظیم کاسه‌ای 70 سانتی' },
};

interface Dimension {
  length: string;
  width: string;
  height: string;
}

interface ScaffoldGroup {
  label: string;
  dimensions: Dimension[];
  unitCount: string;
  description: string;
  orig?: any;
}

interface ExpertPricingEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: {
    id: string;
    code: string;
    address?: string;
    detailed_address?: string | null;
    notes?: any;
    subcategory?: { name?: string } | null;
    location_lat?: number | null;
    location_lng?: number | null;
    hierarchy_project_id?: string | null;
  };
  onSuccess?: () => void;
}

export const ExpertPricingEditDialog = ({
  open,
  onOpenChange,
  order,
  onSuccess
}: ExpertPricingEditDialogProps) => {
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  // Parse existing notes
  const parsedNotes = typeof order.notes === 'object' ? order.notes : parseOrderNotes(order.notes);

  // Form state
  const [description, setDescription] = useState('');
  const [dimensions, setDimensions] = useState<Dimension[]>([{ length: '', width: '', height: '' }]);
  const [unitCount, setUnitCount] = useState('');
  const [requestedDate, setRequestedDate] = useState('');

  // Rental item state
  const [isRentalOrder, setIsRentalOrder] = useState(false);
  const [selectedItem1, setSelectedItem1] = useState('');
  const [quantity1, setQuantity1] = useState('');
  const [selectedItem2, setSelectedItem2] = useState('');
  const [quantity2, setQuantity2] = useState('');

  // Multi-scaffold mode state
  const [multiOrderMode, setMultiOrderMode] = useState(false);
  const [scaffoldGroups, setScaffoldGroups] = useState<ScaffoldGroup[]>([]);

  // Address editing state (single field)
  const [address, setAddress] = useState('');
  const [locationLat, setLocationLat] = useState<number | null>(null);
  const [locationLng, setLocationLng] = useState<number | null>(null);
  const [showLocationModal, setShowLocationModal] = useState(false);

  // Initialize form with existing data when dialog opens
  useEffect(() => {
    if (open && parsedNotes) {
      setDescription(parsedNotes.description || '');
      setUnitCount(parsedNotes.unit_count ? String(parsedNotes.unit_count) : '');
      setRequestedDate(parsedNotes.requested_date || '');

      // Combine (address + detailed_address) into ONE address string for display/edit
      const baseAddress = (order.address || '').trim();
      const extraAddress = (order.detailed_address || '').trim();
      const combinedAddress = baseAddress && extraAddress && extraAddress !== baseAddress
        ? `${baseAddress}، ${extraAddress}`
        : (baseAddress || extraAddress);

      setAddress(combinedAddress);
      setLocationLat(order.location_lat || null);
      setLocationLng(order.location_lng || null);

      // Detect rental order
      if (parsedNotes.item_type) {
        setIsRentalOrder(true);
        const key1 = Object.entries(EXPERT_RENTAL_ITEMS).find(([_, v]) => v.label === parsedNotes.item_type)?.[0] || '';
        setSelectedItem1(key1);
        setQuantity1(parsedNotes.quantity?.toString() || '');
        if (parsedNotes.item_type_2) {
          const key2 = Object.entries(EXPERT_RENTAL_ITEMS).find(([_, v]) => v.label === parsedNotes.item_type_2)?.[0] || '';
          setSelectedItem2(key2);
          setQuantity2(parsedNotes.quantity_2?.toString() || '');
        } else {
          setSelectedItem2('');
          setQuantity2('');
        }
      } else {
        setIsRentalOrder(false);
      }

      // Parse existing dimensions
      const initialDims: Dimension[] =
        parsedNotes.dimensions && Array.isArray(parsedNotes.dimensions) && parsedNotes.dimensions.length > 0
          ? parsedNotes.dimensions.map((d: any) => ({
              length: d.length?.toString() || '',
              width: d.width?.toString() || '',
              height: d.height?.toString() || ''
            }))
          : [{ length: '', width: '', height: '' }];
      setDimensions(initialDims);

      // Parse existing multi-scaffold state
      if (parsedNotes.is_multi_scaffold && Array.isArray(parsedNotes.scaffolds) && parsedNotes.scaffolds.length > 0) {
        setMultiOrderMode(true);
        setScaffoldGroups(
          parsedNotes.scaffolds.map((s: any, idx: number) => ({
            label: s.label || `داربست ${idx + 1}`,
            dimensions:
              Array.isArray(s.dimensions) && s.dimensions.length > 0
                ? s.dimensions.map((d: any) => ({
                    length: d.length?.toString() || '',
                    width: d.width?.toString() || '',
                    height: d.height?.toString() || '',
                  }))
                : [{ length: '', width: '', height: '' }],
            unitCount: s.unit_count ? String(s.unit_count) : '',
            description: s.description || '',
            orig: s,
          }))
        );
      } else {
        setMultiOrderMode(false);
        setScaffoldGroups([]);
      }
    }
  }, [open]);

  const handleToggleMultiOrderMode = (checked: boolean) => {
    setMultiOrderMode(checked);
    if (checked) {
      if (scaffoldGroups.length === 0) {
        const firstDims = dimensions.length > 0 ? dimensions.map(d => ({ ...d })) : [{ length: '', width: '', height: '' }];
        setScaffoldGroups([
          { label: 'داربست 1', dimensions: firstDims, unitCount, description: '' },
          { label: 'داربست 2', dimensions: [{ length: '', width: '', height: '' }], unitCount: '', description: '' },
        ]);
      }
    } else if (scaffoldGroups.length > 0) {
      const first = scaffoldGroups[0];
      if (first?.dimensions?.length) {
        setDimensions(first.dimensions.map(d => ({ ...d })));
      }
      if (first?.unitCount) {
        setUnitCount(first.unitCount);
      }
    }
  };

  const addDimension = () => {
    setDimensions([...dimensions, { length: '', width: '', height: '' }]);
  };

  const removeDimension = (index: number) => {
    if (dimensions.length > 1) {
      setDimensions(dimensions.filter((_, i) => i !== index));
    }
  };

  const updateDimension = (index: number, field: keyof Dimension, value: string) => {
    const updated = [...dimensions];
    updated[index][field] = value;
    setDimensions(updated);
  };

  // Calculate volume for each row: if width > 0 → L×W×H (m³), else L×H (m²)
  const hasAnyWidth = dimensions.some((d) => (parseFloat(d.width) || 0) > 0);
  const unitLabel = hasAnyWidth ? 'متر مکعب' : 'متر مربع';

  const calculateDimensionArea = (dim: Dimension) => {
    const l = parseFloat(dim.length) || 0;
    const w = parseFloat(dim.width) || 0;
    const h = parseFloat(dim.height) || 0;
    if (l > 0 && h > 0) {
      return hasAnyWidth ? l * (w || 1) * h : l * h;
    }
    return 0;
  };

  const totalArea = dimensions.reduce((sum, dim) => sum + calculateDimensionArea(dim), 0);

  // Handle location selection from map modal
  const handleLocationSelect = (lat: number, lng: number) => {
    setLocationLat(lat);
    setLocationLng(lng);
    setShowLocationModal(false);
  };

  // Sync location to hierarchy (for globe map)
  const syncHierarchyLocation = async (lat: number, lng: number) => {
    const hierarchyProjectId = order.hierarchy_project_id;
    if (!hierarchyProjectId) return;

    const { data: hierarchy, error: hierarchyError } = await supabase
      .from('projects_hierarchy')
      .select('location_id')
      .eq('id', hierarchyProjectId)
      .maybeSingle();

    if (hierarchyError) throw hierarchyError;

    const locationId = (hierarchy as any)?.location_id as string | undefined;
    if (!locationId) return;

    const { error: locationError } = await supabase
      .from('locations')
      .update({ lat, lng, address_line: address, updated_at: new Date().toISOString() })
      .eq('id', locationId);

    if (locationError) throw locationError;
  };

  const handleSave = async () => {
    setSaving(true);

    try {
      // Build updated notes - preserve existing fields
      const updatedNotes: any = {
        ...parsedNotes,
        is_expert_pricing_request: true,
        description: description,
        requested_date: requestedDate || null,
      };

      // Add rental or dimension data
      if (isRentalOrder) {
        updatedNotes.item_type = selectedItem1 ? EXPERT_RENTAL_ITEMS[selectedItem1]?.label : null;
        updatedNotes.quantity = selectedItem1 ? parseInt(quantity1) || null : null;
        updatedNotes.item_type_2 = selectedItem2 ? EXPERT_RENTAL_ITEMS[selectedItem2]?.label : null;
        updatedNotes.quantity_2 = selectedItem2 ? parseInt(quantity2) || null : null;
      } else if (multiOrderMode) {
        const allDims = scaffoldGroups.flatMap(g => g.dimensions.filter(d => d.length || d.width || d.height));
        const multiHasWidth = allDims.some(d => (parseFloat(d.width) || 0) > 0);
        const multiTotalArea = allDims.reduce((sum, d) => {
          const l = parseFloat(d.length) || 0;
          const w = parseFloat(d.width) || 0;
          const h = parseFloat(d.height) || 0;
          if (l > 0 && h > 0) return sum + (multiHasWidth ? l * (w || 1) * h : l * h);
          return sum;
        }, 0);
        updatedNotes.is_multi_scaffold = true;
        updatedNotes.dimensions = allDims.length > 0 ? allDims : [{ length: '0', width: '0', height: '0' }];
        updatedNotes.total_area = multiTotalArea;
        updatedNotes.unit_count = null;
        updatedNotes.scaffolds = scaffoldGroups.map((g, i) => ({
          ...(g.orig || {}),
          label: g.label || `داربست ${i + 1}`,
          dimensions: g.dimensions.filter(d => d.length || d.width || d.height),
          unit_count: parseLocalizedNumber(g.unitCount) || null,
          description: g.description || '',
        }));
      } else {
        updatedNotes.is_multi_scaffold = false;
        updatedNotes.scaffolds = null;
        updatedNotes.dimensions = dimensions.filter(d => d.length || d.width || d.height);
        updatedNotes.total_area = totalArea;
        updatedNotes.unit_count = unitCount ? parseInt(unitCount) || 0 : 0;
      }

      // IMPORTANT: Only ONE address field is stored; detailed_address is cleared
      const updateData: any = {
        notes: updatedNotes,
        address: address,
        detailed_address: null,
      };

      // Update location if changed
      if (locationLat !== null && locationLng !== null) {
        updateData.location_lat = locationLat;
        updateData.location_lng = locationLng;
      }

      // If unit_price exists and total_area changed, recalculate payment_amount
      const existingUnitPrice = parsedNotes?.unit_price;
      const existingPerItemPrice = parsedNotes?.per_item_price;
      const newCount = multiOrderMode
        ? scaffoldGroups.reduce((sum, g) => sum + (parseLocalizedNumber(g.unitCount) || 0), 0)
        : (unitCount ? parseInt(unitCount) || 0 : 0);
      const effectiveArea = multiOrderMode ? (Number(updatedNotes.total_area) || 0) : totalArea;
      if (existingPerItemPrice && existingPerItemPrice > 0 && newCount > 0) {
        const newPaymentAmount = Math.round(existingPerItemPrice * newCount);
        updateData.payment_amount = newPaymentAmount;
        updatedNotes.manager_set_price = newPaymentAmount;
        updatedNotes.pricing_updated_at = new Date().toISOString();
        updateData.notes = updatedNotes;
      } else if (existingUnitPrice && existingUnitPrice > 0 && effectiveArea > 0) {
        const newPaymentAmount = Math.round(existingUnitPrice * effectiveArea);
        updateData.payment_amount = newPaymentAmount;
        
        // Update notes with new calculated price
        updatedNotes.manager_set_price = newPaymentAmount;
        updatedNotes.pricing_updated_at = new Date().toISOString();
        updateData.notes = updatedNotes;
      }

      const { error } = await supabase
        .from('projects_v3')
        .update(updateData)
        .eq('id', order.id);

      if (error) throw error;

      // Sync location to hierarchy for globe map
      if (locationLat !== null && locationLng !== null) {
        await syncHierarchyLocation(locationLat, locationLng);
      }

      toast({
        title: 'ذخیره شد',
        description: 'اطلاعات سفارش با موفقیت بروزرسانی شد',
      });

      onOpenChange(false);
      onSuccess?.();

    } catch (error: any) {
      console.error('Error updating order:', error);
      toast({
        title: 'خطا',
        description: error.message || 'خطا در ذخیره اطلاعات',
        variant: 'destructive'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            ویرایش درخواست قیمت‌گذاری - کد {order.code}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Service Info */}
          <div className="p-4 bg-muted rounded-lg space-y-2">
            <p className="text-sm text-muted-foreground">
              نوع خدمات:{' '}
              <span className="font-medium text-foreground">
                {order.subcategory?.name || parsedNotes?.service_type || 'داربست فلزی'}
              </span>
            </p>
          </div>

          {/* Multi-scaffold toggle (for scaffolding with/without materials) */}
          {!isRentalOrder && (
            <div className="p-4 border-2 border-primary/30 rounded-lg bg-primary/5">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <Checkbox
                  id="expert-edit-multi-order-mode"
                  checked={multiOrderMode}
                  onCheckedChange={(c) => handleToggleMultiOrderMode(!!c)}
                  disabled={saving}
                  className="mt-1"
                />
                <div className="flex-1 text-right">
                  <div className="font-semibold text-sm">درخواست چند داربست همزمان در یک مکان</div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    اگر در یک آدرس بیش از یک داربست نیاز دارید این گزینه را فعال کنید. هزینه حمل و نقل فقط یک‌بار محاسبه و به‌صورت مساوی بین داربست‌ها تقسیم می‌شود.
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Address Editing */}
          <div className="space-y-3 p-4 border rounded-lg bg-background">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" />
                آدرس پروژه
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowLocationModal(true)}
                className="gap-1"
              >
                <Edit className="h-3 w-3" />
                ویرایش موقعیت روی نقشه
              </Button>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">آدرس پروژه</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="آدرس کامل پروژه را وارد کنید..."
              />
            </div>

            {locationLat && locationLng && (
              <p className="text-xs text-muted-foreground text-center">
                📍 موقعیت: {locationLat.toFixed(5)}, {locationLng.toFixed(5)}
              </p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label>توضیحات سفارش</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="توضیحات خود را درباره سفارش وارد کنید..."
              rows={3}
            />
          </div>

          {/* Rental Items or Dimensions */}
          {isRentalOrder ? (
            <div className="space-y-4 p-4 border rounded-lg bg-background">
              <Label className="text-base font-semibold">اقلام کرایه</Label>

              {/* Item 1 */}
              <div className="space-y-2 p-3 border rounded-lg">
                <Label className="text-sm">کالای اول</Label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs text-muted-foreground">نوع کالا</Label>
                    <Select value={selectedItem1} onValueChange={setSelectedItem1}>
                      <SelectTrigger>
                        <SelectValue placeholder="انتخاب کالا" />
                      </SelectTrigger>
                      <SelectContent className="bg-background z-[100000]">
                        {Object.entries(EXPERT_RENTAL_ITEMS).map(([key, item]) => (
                          <SelectOption key={key} value={key}>{item.label}</SelectOption>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">تعداد</Label>
                    <Input
                      type="number"
                      value={quantity1}
                      onChange={(e) => setQuantity1(e.target.value)}
                      placeholder="تعداد"
                      min="1"
                    />
                  </div>
                </div>
              </div>

              {/* Item 2 */}
              <div className="space-y-2 p-3 border rounded-lg">
                <Label className="text-sm">کالای دوم (اختیاری)</Label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs text-muted-foreground">نوع کالا</Label>
                    <Select value={selectedItem2 || 'none'} onValueChange={(v) => { setSelectedItem2(v === 'none' ? '' : v); if (v === 'none') setQuantity2(''); }}>
                      <SelectTrigger>
                        <SelectValue placeholder="انتخاب کالا" />
                      </SelectTrigger>
                      <SelectContent className="bg-background z-[100000]">
                        <SelectOption value="none">بدون کالای دوم</SelectOption>
                        {Object.entries(EXPERT_RENTAL_ITEMS)
                          .filter(([key]) => key !== selectedItem1)
                          .map(([key, item]) => (
                            <SelectOption key={key} value={key}>{item.label}</SelectOption>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">تعداد</Label>
                    <Input
                      type="number"
                      value={quantity2}
                      onChange={(e) => setQuantity2(e.target.value)}
                      placeholder="تعداد"
                      min="1"
                      disabled={!selectedItem2}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : multiOrderMode ? (
            <div className="space-y-4">
              {scaffoldGroups.map((group, gIdx) => (
                <div key={gIdx} className="p-3 border-2 border-primary/30 rounded-lg space-y-3 bg-muted/20">
                  <div className="flex items-center justify-between gap-2">
                    <Input
                      value={group.label}
                      onChange={(e) => {
                        const next = [...scaffoldGroups];
                        next[gIdx] = { ...next[gIdx], label: e.target.value };
                        setScaffoldGroups(next);
                      }}
                      placeholder={`داربست ${gIdx + 1}`}
                      className="max-w-[200px] font-semibold"
                    />
                    {scaffoldGroups.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setScaffoldGroups(prev => prev.filter((_, i) => i !== gIdx))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-2 text-sm">
                      <Ruler className="h-4 w-4" />
                      ابعاد داربست
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const next = [...scaffoldGroups];
                        next[gIdx] = {
                          ...next[gIdx],
                          dimensions: [...next[gIdx].dimensions, { length: '', width: '', height: '' }],
                        };
                        setScaffoldGroups(next);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5 ml-1" />
                      افزودن ابعاد
                    </Button>
                  </div>

                  {group.dimensions.map((dim, dIdx) => (
                    <div key={dIdx} className="flex gap-2 items-center">
                      <Input
                        type="number"
                        placeholder="طول"
                        value={dim.length}
                        onChange={(e) => {
                          const next = [...scaffoldGroups];
                          const dims = [...next[gIdx].dimensions];
                          dims[dIdx] = { ...dims[dIdx], length: e.target.value };
                          next[gIdx] = { ...next[gIdx], dimensions: dims };
                          setScaffoldGroups(next);
                        }}
                      />
                      <Input
                        type="number"
                        placeholder="عرض"
                        value={dim.width}
                        onChange={(e) => {
                          const next = [...scaffoldGroups];
                          const dims = [...next[gIdx].dimensions];
                          dims[dIdx] = { ...dims[dIdx], width: e.target.value };
                          next[gIdx] = { ...next[gIdx], dimensions: dims };
                          setScaffoldGroups(next);
                        }}
                      />
                      <Input
                        type="number"
                        placeholder="ارتفاع"
                        value={dim.height}
                        onChange={(e) => {
                          const next = [...scaffoldGroups];
                          const dims = [...next[gIdx].dimensions];
                          dims[dIdx] = { ...dims[dIdx], height: e.target.value };
                          next[gIdx] = { ...next[gIdx], dimensions: dims };
                          setScaffoldGroups(next);
                        }}
                      />
                      {group.dimensions.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            const next = [...scaffoldGroups];
                            next[gIdx] = {
                              ...next[gIdx],
                              dimensions: next[gIdx].dimensions.filter((_, i) => i !== dIdx),
                            };
                            setScaffoldGroups(next);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs text-muted-foreground">تعداد (اختیاری)</Label>
                      <Input
                        type="number"
                        min="0"
                        value={group.unitCount}
                        onChange={(e) => {
                          const next = [...scaffoldGroups];
                          next[gIdx] = { ...next[gIdx], unitCount: e.target.value };
                          setScaffoldGroups(next);
                        }}
                        placeholder="مثلا: ۲ عدد"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">توضیحات این داربست (اختیاری)</Label>
                      <Input
                        value={group.description}
                        onChange={(e) => {
                          const next = [...scaffoldGroups];
                          next[gIdx] = { ...next[gIdx], description: e.target.value };
                          setScaffoldGroups(next);
                        }}
                        placeholder="توضیح مختصر..."
                      />
                    </div>
                  </div>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                className="w-full border-dashed border-2 border-primary/40"
                onClick={() =>
                  setScaffoldGroups(prev => [
                    ...prev,
                    {
                      label: `داربست ${prev.length + 1}`,
                      dimensions: [{ length: '', width: '', height: '' }],
                      unitCount: '',
                      description: '',
                    },
                  ])
                }
              >
                <Plus className="h-4 w-4 ml-1" />
                افزودن داربست جدید
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>ابعاد کار (متر)</Label>
                <Button type="button" variant="outline" size="sm" onClick={addDimension}>
                  <Plus className="h-4 w-4 ml-1" />
                  افزودن ابعاد
                </Button>
              </div>

              {dimensions.map((dim, index) => {
                const rowArea = calculateDimensionArea(dim);
                return (
                  <div key={index} className="space-y-1">
                    <div className="flex gap-2 items-center">
                      <div className="flex-1">
                        <Input type="number" placeholder="طول" value={dim.length} onChange={(e) => updateDimension(index, 'length', e.target.value)} />
                      </div>
                      <div className="flex-1">
                        <Input type="number" placeholder="عرض" value={dim.width} onChange={(e) => updateDimension(index, 'width', e.target.value)} />
                      </div>
                      <div className="flex-1">
                        <Input type="number" placeholder="ارتفاع" value={dim.height} onChange={(e) => updateDimension(index, 'height', e.target.value)} />
                      </div>
                      {dimensions.length > 1 && (
                        <Button type="button" variant="ghost" size="icon" onClick={() => removeDimension(index)} className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    {rowArea > 0 && (
                      <p className="text-xs text-muted-foreground text-left">
                        متراژ: <span className="font-semibold text-primary">{rowArea.toLocaleString('fa-IR')} {unitLabel}</span>
                      </p>
                    )}
                  </div>
                );
              })}

              {totalArea > 0 && (
                <div className="p-3 bg-primary/10 rounded-lg border border-primary/20">
                  <p className="text-sm font-semibold text-primary flex items-center justify-between">
                    <span>مجموع متراژ:</span>
                    <span className="text-lg">{totalArea.toLocaleString('fa-IR')} {unitLabel}</span>
                  </p>
                </div>
              )}

              {/* تعداد سفارش */}
              <div className="space-y-2 p-3 border rounded-lg bg-background">
                <Label className="text-sm">تعداد (اختیاری)</Label>
                <Input
                  type="number"
                  min="0"
                  value={unitCount}
                  onChange={(e) => setUnitCount(e.target.value)}
                  placeholder="مثلا: ۱۲ عدد"
                />
                <p className="text-xs text-muted-foreground">
                  در صورتی که سفارش شامل تعداد مشخصی است، مدیر می‌تواند بر اساس «فی هر عدد» قیمت‌گذاری کند.
                </p>
              </div>
            </div>
          )}

          {/* Requested Date */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" />
              تاریخ درخواست اجرا
            </Label>
            <PersianDatePicker
              value={requestedDate}
              onChange={setRequestedDate}
              placeholder="انتخاب تاریخ و زمان"
              timeMode="ampm"
            />
          </div>

          {/* Media Section */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4" />
              تصاویر و ویدیوهای سفارش
            </Label>
            <OrderMediaSection orderId={order.id} canDelete={true} canUpload={true} />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-4">
            <Button
              onClick={handleSave}
              disabled={saving}
              className="flex-1"
              size="lg"
            >
              {saving ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  در حال ذخیره...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Save className="h-4 w-4" />
                  ذخیره تغییرات
                </span>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              انصراف
            </Button>
          </div>
        </div>
      </DialogContent>

      {/* Location Map Modal */}
      <LocationMapModal
        isOpen={showLocationModal}
        onClose={() => setShowLocationModal(false)}
        onLocationSelect={handleLocationSelect}
        initialLat={locationLat || order.location_lat || 35.6892}
        initialLng={locationLng || order.location_lng || 51.389}
      />
    </Dialog>
  );
};